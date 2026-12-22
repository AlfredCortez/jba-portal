"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { demoSignIn, sendLink } from "./actions";

export default function LoginForm() {
  // Each form remembers what the server sent back: errors, messages.
  const [linkState, sendLinkAction, sending] = useActionState(sendLink, null);
  const [demoState, demoAction, demoing] = useActionState(demoSignIn, null);
  const linkExpired = useSearchParams().get("link") === "expired";

  return (
    <>
      {linkState?.sent ? (
        <p role="status" className="notice">{linkState.message}</p>
      ) : (
        <form action={sendLinkAction} className="stack">
          {linkExpired && (
            <p className="error" role="alert">That sign-in link has expired or was already used. Send a new one.</p>
          )}
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required />
          {linkState?.error && <p className="error" role="alert">{linkState.error}</p>}
          <button className="button" disabled={sending}>{sending ? "Sending" : "Email me a sign-in link"}</button>
        </form>
      )}

      <div className="demo">
        <h2>Just looking?</h2>
        <p>Try the portal with made-up jobs.</p>
        <form action={demoAction} className="demo-buttons">
          <button className="button light" name="role" value="customer" disabled={demoing}>Try as customer</button>
          <button className="button light" name="role" value="employee" disabled={demoing}>Try as employee</button>
          <button className="button light" name="role" value="admin" disabled={demoing}>Try as admin</button>
        </form>
        {demoState?.error && <p className="error" role="alert">{demoState.error}</p>}
      </div>
    </>
  );
}
