import { Suspense } from "react";
import LoginForm from "./LoginForm";

export const metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <main className="login">
      <div className="card stack">
        <h1>JBA Ventures job portal</h1>
        <p>Log in to see your jobs, photos, quotes and invoices.</p>
        <Suspense>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
