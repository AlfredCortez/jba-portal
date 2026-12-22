"use client";

import { useActionState, useState } from "react";
import { demoSignIn } from "./actions";
import CodeLogin from "./CodeLogin";

export default function LoginForm() {
  const [demoState, demoAction, demoing] = useActionState(demoSignIn, null);
  // Bumping this number starts the code login over with a fresh, empty form.
  const [attempt, setAttempt] = useState(0);

  return (
    <>
      <CodeLogin key={attempt} onStartOver={() => setAttempt((n) => n + 1)} />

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
