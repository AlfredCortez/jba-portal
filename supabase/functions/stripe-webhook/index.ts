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

const STAGES = ["quote_sent", "approved", "deposit_paid", "measured", "ordered", "scheduled", "installed", "paid_in_full"];
const reply = (text: string, status = 200) => new Response(text, { status });

// Write down what happened, once per Stripe message.
async function record(event: Stripe.Event, session: Stripe.Checkout.Session, result: string) {
  console.log(`Payment ${event.id}: ${result}`);
  const { error } = await db.from("payment_events").upsert(
    {
      stripe_event_id: event.id,
      stripe_session_id: session.id,
      invoice_id: session.metadata?.invoice_id ?? null,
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

  // 2. Find the invoice this payment was for.
  const invoiceId = session.metadata?.invoice_id;
  const { data: invoice, error: lookupError } = await db
    .from("invoices")
    .select("id, job_id, kind, amount_cents, status")
    .eq("id", invoiceId ?? "")
    .maybeSingle();

  // Can't reach the database: tell Stripe to try again later instead of giving up.
  if (lookupError) {
    console.error("Could not look up the invoice:", lookupError.message);
    return reply("Database error", 500);
  }

  if (!invoice) {
    await record(event, session, "No matching invoice. Check this payment in Stripe.");
    return reply("Recorded");
  }
  if (invoice.status === "paid") {
    await record(event, session, "Invoice was already paid. Possible double payment: check Stripe.");
    return reply("Recorded");
  }
  // 3. Only accept the exact amount the invoice asks for.
  if (invoice.status !== "sent" || invoice.amount_cents !== session.amount_total) {
    await record(event, session, `Not applied: invoice is ${invoice.status} for ${invoice.amount_cents}, payment was ${session.amount_total}.`);
    return reply("Recorded");
  }

  // 4. Mark it paid. "status = sent" makes sure a repeat message can't apply twice.
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const { error: invoiceError } = await db
    .from("invoices")
    .update({
      status: "paid",
      paid_on: today,
      stripe_session_id: session.id,
      stripe_payment_intent: typeof session.payment_intent === "string" ? session.payment_intent : null,
    })
    .eq("id", invoice.id)
    .eq("status", "sent");
  if (invoiceError) {
    console.error("Could not mark the invoice paid:", invoiceError.message);
    return reply("Could not update invoice", 500); // Stripe will try again later
  }

  // 5. Move the job forward: deposit paid, or paid in full. Never backward.
  const target = invoice.kind === "deposit" ? "deposit_paid" : invoice.kind === "final" ? "paid_in_full" : null;
  if (target) {
    const { data: job } = await db.from("jobs").select("stage").eq("id", invoice.job_id).single();
    if (job && STAGES.indexOf(job.stage) < STAGES.indexOf(target)) {
      const { error: jobError } = await db.from("jobs").update({ stage: target }).eq("id", invoice.job_id);
      if (jobError) console.error("Invoice paid, but the job step didn't move:", jobError.message);
    }
  }

  await record(event, session, "Invoice marked paid.");
  return reply("Paid");
});
