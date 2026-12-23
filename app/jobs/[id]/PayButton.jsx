"use client";

import { useActionState } from "react";
import { startPayment } from "./payActions";

export default function PayButton({ invoiceId, label = "Pay" }) {
  const [state, action, starting] = useActionState(startPayment, null);

  return (
    <form action={action} className="pay">
      <input type="hidden" name="invoice_id" value={invoiceId} />
      <button className="button small-button" disabled={starting}>{starting ? "Opening" : label}</button>
      {state?.error && <span className="error small" role="alert">{state.error}</span>}
    </form>
  );
}
