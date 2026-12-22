"use client";

import { useActionState } from "react";
import { DEMO_MESSAGE } from "@/lib/viewer-shared";
import { setStatus } from "./actions";

const OPTIONS = {
  quotes: ["draft", "sent", "accepted", "declined"],
  invoices: ["draft", "sent", "paid", "void"],
};
const WORDS = { draft: "Draft", sent: "Sent", accepted: "Accepted", declined: "Declined", paid: "Paid", void: "Void" };

// Admins change a quote's or invoice's status right in the table.
export default function StatusPicker({ jobId, table, id, status }) {
  const [state, action, saving] = useActionState(setStatus, null);

  return (
    <form action={action} className="status-picker">
      <input type="hidden" name="job_id" value={jobId} />
      <input type="hidden" name="table" value={table} />
      <input type="hidden" name="id" value={id} />
      <select name="status" aria-label="Status" defaultValue={status} onChange={(e) => e.target.form.requestSubmit()} disabled={saving}>
        {OPTIONS[table].map((s) => <option key={s} value={s}>{WORDS[s]}</option>)}
      </select>
      {state?.error && (
        <span className="error small" role="alert">{state.error === DEMO_MESSAGE ? "Not saved (demo)" : state.error}</span>
      )}
    </form>
  );
}
