import { Suspense } from "react";
import Logo from "@/components/Logo";
import { WEBSITE_URL } from "@/lib/site";
import LoginForm from "./LoginForm";

export const metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <main className="login">
      <div className="login-wrap">
      <a className="back" href={WEBSITE_URL}>← Back to jbaventures.app</a>
      <div className="card stack">
        <div className="login-brand">
          <Logo />
          <span>JBA Ventures<small>Job portal</small></span>
        </div>
        <h1>Log in</h1>
        <p>Log in to see your jobs, photos, quotes and invoices. We'll email you a code, so there's no password to remember.</p>
        <Suspense>
          <LoginForm />
        </Suspense>
      </div>
      </div>
    </main>
  );
}
