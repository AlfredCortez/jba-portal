// Runs inside Supabase. Stripe calls this when a payment finishes.
// It is the ONLY code that can mark an invoice paid. It uses Supabase's secret key,
// which Supabase provides here automatically and never leaves Supabase.
import Stripe from "npm:stripe@^22";
import { createClient } from "npm:@supabase/supabase-js@2";

const stripe = new Stripe(Deno.env.get("STRIPE_API_KEY") ?? "");
const cryptoProvider = Stripe.createSubtleCryptoProvider();

// Newer projects provide secret keys as a list; older ones as one key.
function secretKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    const key = keys.default ?? Object.values(keys)[0];
    if (key) return key as string;
  } catch {
    // fall through to the older key
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", secretKey(), {
  auth: { persistSession: false },
});

const reply = (text: string, status = 200) => new Response(text, { status });

// Write down what happened, once per Stripe message.
async function record(event: Stripe.Event, session: Stripe.Checkout.Session, invoiceId: string | null, result: string) {
  console.log(`Payment ${event.id}: ${result}`);
  const { error } = await db.from("payment_events").upsert(
    {
      stripe_event_id: event.id,
      stripe_session_id: session.id,
      invoice_id: invoiceId,
      amount_cents: session.amount_total,
      result,
    },
    { onConflict: "stripe_event_id", ignoreDuplicates: true },
  );
  if (error) console.error("Could not save the payment record:", error.message);
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return reply("Not allowed", 405);

  // 1. Prove the message really came from Stripe. Anything else is thrown away.
  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      body,
      request.headers.get("Stripe-Signature") ?? "",
      Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "",
      undefined,
      cryptoProvider,
    );
  } catch {
    return reply("Signature check failed", 400);
  }

  if (event.type !== "checkout.session.completed") return reply("Ignored");
  const session = event.data.object as Stripe.Checkout.Session;
  if (session.payment_status !== "paid") return reply("Not paid yet");

  // 2. Which invoice was this for? The id has to look like an id before we use it.
  const invoiceId = session.metadata?.invoice_id ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(invoiceId)) {
    await record(event, session, null, "No invoice id on this payment. Check it in Stripe.");
    return reply("Recorded");
  }

  // 3. Let the database settle it in one step: check the amount, mark the invoice
  //    and any credits paid, and move the job. See sql/10_scheduling_and_credits.sql.
  const { data: result, error } = await db.rpc("settle_invoice", {
    invoice: invoiceId,
    paid_cents: session.amount_total,
    session_id: session.id,
    intent: typeof session.payment_intent === "string" ? session.payment_intent : null,
  });

  // Something went wrong and nothing was changed: tell Stripe to try again later.
  if (error) {
    console.error("Could not settle the invoice:", error.message);
    return reply("Database error", 500);
  }

  // The invoice may have been deleted. Then the record can't point to it.
  const missing = result.startsWith("No matching invoice");
  await record(event, session, missing ? null : invoiceId, missing ? `${result} (${invoiceId})` : result);
  return reply(result.startsWith("Invoice marked paid") ? "Paid" : "Recorded");
});
