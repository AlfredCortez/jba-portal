"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { centsFrom } from "@/lib/billing";
import { createClient } from "@/lib/supabase/client";
import { DEMO_MESSAGE } from "@/lib/viewer-shared";

const MAX_BYTES = 10 * 1024 * 1024; // matches the limit on the documents folder

// Admin form to add a quote or invoice, with an optional PDF.
export default function DocumentForm({ jobId, kind, isDemo }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const isQuote = kind === "quote";

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setError("");
    if (isDemo) return setError(DEMO_MESSAGE);

    const number = form.number.value.trim();
    // People type dollars; we store cents. "1,250.50" becomes 125050.
    let cents = centsFrom(form.amount.value);
    // Credits are stored below zero, whether or not you typed the minus sign.
    if (!isQuote && form.kind.value === "credit" && cents) cents = -Math.abs(cents);
    const file = form.pdf.files[0];

    if (!number) return setError("Give it a number, like Q-1043.");
    if (cents === null || (isQuote && cents < 0)) return setError("Enter the amount in dollars, like 1250.00.");
    if (!isQuote && cents === 0) return setError("The amount can't be zero.");
    if (file && file.type !== "application/pdf") return setError("Attach a PDF file.");
    if (file && file.size > MAX_BYTES) return setError("That PDF is over 10 MB.");

    setSaving(true);
    const supabase = createClient();
    let pdfPath = null;

    if (file) {
      pdfPath = `${jobId}/${kind}-${crypto.randomUUID()}.pdf`;
      const { error: uploadError } = await supabase.storage.from("job-documents").upload(pdfPath, file, { contentType: "application/pdf" });
      if (uploadError) {
        setSaving(false);
        return setError("The PDF didn't upload. Try again.");
      }
    }

    const row = { job_id: jobId, number, amount_cents: cents, status: "draft", pdf_path: pdfPath };
    if (!isQuote) {
      row.kind = form.kind.value === "credit" ? "other" : form.kind.value;
      row.due_on = form.due_on.value || null;
    }

    const { error: saveError } = await supabase.from(isQuote ? "quotes" : "invoices").insert(row);
    setSaving(false);
    if (saveError) {
      if (pdfPath) await supabase.storage.from("job-documents").remove([pdfPath]); // don't leave an orphan file
      return setError(saveError.code === "23505" ? "That number is already used." : "It couldn't be saved. Try again.");
    }

    form.reset();
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return <button type="button" className="button light" onClick={() => setOpen(true)}>Add {isQuote ? "a quote" : "an invoice"}</button>;
  }

  return (
    <form onSubmit={handleSubmit} className="stack add-document">
      <div className="form-grid">
        <div className="stack">
          <label htmlFor={`${kind}-number`}>{isQuote ? "Quote" : "Invoice"} number</label>
          <input id={`${kind}-number`} name="number" required maxLength={40} placeholder={isQuote ? "Q-1043" : "INV-2110"} />
        </div>
        <div className="stack">
          <label htmlFor={`${kind}-amount`}>Amount ($)</label>
          <input id={`${kind}-amount`} name="amount" inputMode="decimal" required placeholder="1250.00" />
        </div>
        {!isQuote && (
          <>
            <div className="stack">
              <label htmlFor="invoice-kind">Type</label>
              <select id="invoice-kind" name="kind" defaultValue="deposit">
                <option value="deposit">Deposit</option>
                <option value="final">Final</option>
                <option value="other">Other</option>
                <option value="credit">Credit (we owe them)</option>
              </select>
            </div>
            <div className="stack">
              <label htmlFor="invoice-due">Due date</label>
              <input id="invoice-due" name="due_on" type="date" />
            </div>
          </>
        )}
        <div className={`stack ${isQuote ? "wide" : "full"}`}>
          <label htmlFor={`${kind}-pdf`}>PDF (optional)</label>
          <input id={`${kind}-pdf`} name="pdf" type="file" accept="application/pdf" />
        </div>
      </div>
      {!isQuote && <p className="muted small">Owe them for something, like a repair? Pick <b>Credit</b> or type a minus amount. It comes off their next payment on this job.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="button-row">
        <button className="button" disabled={saving}>{saving ? "Saving" : "Save draft"}</button>
        <button type="button" className="button light" onClick={() => setOpen(false)}>Cancel</button>
        <p className="muted small">Saved as a draft. Customers can't see it until you set it to Sent.</p>
      </div>
    </form>
  );
}
