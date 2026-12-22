"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Only these three can be used by the demo buttons.
const DEMO_LOGINS = {
  admin: "admin.demo@example.com",
  employee: "lead.demo@example.com",
  customer: "pm.demo@example.com",
};

// A real login: email a one-time sign-in link.
// shouldCreateUser is false, so only people you've added can log in.
export async function sendLink(previous, formData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email.includes("@")) return { error: "Enter your email address." };

  // The link brings people back to this same website, wherever it's running.
  const origin = (await headers()).get("origin");

  const supabase = await createClient();
  await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${origin}/auth/callback` },
  });

  // Same message whether or not the email has an account, so nobody can use
  // this form to find out who your customers are.
  return { sent: true, message: `If ${email} has an account, a sign-in link is on its way. Open it in this browser.` };
}

// The "Try as..." buttons. The password stays on the server and never reaches the browser.
export async function demoSignIn(previous, formData) {
  const email = DEMO_LOGINS[formData.get("role")];
  const password = process.env.DEMO_PASSWORD;
  if (!email || !password) return { error: "The demo isn't set up yet." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "The demo login didn't work. Check DEMO_PASSWORD in .env.local." };

  redirect("/jobs");
}
