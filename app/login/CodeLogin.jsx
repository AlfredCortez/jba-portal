"use client";

import { useActionState } from "react";
import { sendCode, verifyCode } from "./actions";

// Two steps: type your email, then type the 6-digit code that was emailed to you.
// A code works on any device, unlike a link, which only works in the browser that asked for it.
export default function CodeLogin({ onStartOver }) {
  const [sendState, sendAction, sending] = useActionState(sendCode, null);
  const [verifyState, verifyAction, verifying] = useActionState(verifyCode, null);

  if (!sendState?.sent) {
    return (
      <form action={sendAction} className="stack">
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" required />
        {sendState?.error && <p className="error" role="alert">{sendState.error}</p>}
        <button className="button" disabled={sending}>{sending ? "Sending" : "Email me a code"}</button>
      </form>
    );
  }

  return (
    <div className="stack">
      <p role="status" className="notice">
        If <b>{sendState.email}</b> has an account, we just emailed it a sign-in code. It can take a minute, so check spam too.
      </p>
      <form action={verifyAction} className="stack">
        <input type="hidden" name="email" value={sendState.email} />
        <label htmlFor="code">Code</label>
        <input id="code" name="code" className="code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={10} required autoFocus />
        {verifyState?.error && <p className="error" role="alert">{verifyState.error}</p>}
        <button className="button" disabled={verifying}>{verifying ? "Checking" : "Log in"}</button>
      </form>
      <div className="button-row">
        {/* Sends the same email address again for a fresh code. */}
        <form action={sendAction}>
          <input type="hidden" name="email" value={sendState.email} />
          <button className="link-button" disabled={sending}>{sending ? "Sending" : "Send a new code"}</button>
        </form>
        <button type="button" className="link-button" onClick={onStartOver}>Use a different email</button>
      </div>
    </div>
  );
}
