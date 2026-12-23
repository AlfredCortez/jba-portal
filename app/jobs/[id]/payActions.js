"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Stripe from "stripe";
import { openCredit } from "@/lib/billing";
import { isId, money } from "@/lib/format";
import { getViewer } from "@/lib/viewer";

// Starts a payment for one invoice and sends the customer to Stripe's page.
export async function startPayment(previous, formData) {
  const invoiceId = String(formData.get("invoice_id"));
  if (!isId(invoiceId)) return { error: "That invoice wasn't found." };

  const viewer = await getViewer();
  if (viewer.role !== "customer") return { error: "Only customers on this job can pay invoices." };

  const stripeKey = process.env.STRIPE_SECRET_KEY ?? "";
  if (!stripeKey) return { error: "Online payment isn't set up yet. Call 1-888-280-4331 to pay." };
  // Demo customers may try paying, but only with Stripe's fake test cards.
  if (viewer.isDemo && !stripeKey.includes("_test_")) return { error: "Demo accounts can't make real payments." };

  // The database rules only return this invoice if the customer is on the job and it's been sent.
  // The amount comes from the database, never from the browser, so nobody can change the price.
  const { data: invoice } = await viewer.supabase
    .from("invoices")
    .select("id, job_id, number, kind, amount_cents, status, jobs (title)")
    .eq("id", invoiceId)
    .maybeSingle();
  if (!invoice) return { error: "That invoice wasn't found." };
  if (invoice.status !== "sent") return { error: "This invoice isn't waiting for payment." };

  if (invoice.amount_cents <= 0) return { error: "This is a credit, so there's nothing to pay." };

  // If JBA owes them money on this job, it comes off this payment. The payment
  // function checks this same total again before it marks anything paid.
  const { data: bills, error: billsError } = await viewer.supabase
    .from("invoices")
    .select("amount_cents, status")
    .eq("job_id", invoice.job_id)
    .eq("status", "sent");
  if (billsError) return { error: "The payment couldn't start. Try again in a minute." };
  const credit = openCredit(bills);
  const total = invoice.amount_cents + credit;
  if (total < 50) return { error: "Your credit covers almost all of this. Call 1-888-280-4331 and we'll settle it." }; // Stripe's minimum is 50 cents

  const origin = (await headers()).get("origin");
  const jobPage = `${origin}/jobs/${invoice.job_id}`;

  let url;
  try {
    const stripe = new Stripe(stripeKey);
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: total,
            product_data: { name: `Invoice ${invoice.number} (${invoice.kind})`, description: [invoice.jobs?.title, credit && `${money(invoice.amount_cents)} less your ${money(-credit)} credit`].filter(Boolean).join(". ") || undefined },
          },
        },
      ],
      metadata: { invoice_id: invoice.id, job_id: invoice.job_id },
      payment_intent_data: { metadata: { invoice_id: invoice.id } },
      success_url: `${jobPage}?payment=success`,
      cancel_url: `${jobPage}?payment=cancelled`,
    });
    url = session.url;
  } catch (error) {
    // Shows in the terminal (or Vercel's logs) so you can see Stripe's reason.
    console.error("Stripe checkout failed:", error?.message);
    return { error: "Stripe couldn't start the payment. Try again in a minute." };
  }

  redirect(url);
}
