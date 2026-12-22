"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Only these three can be used by the demo buttons.
const DEMO_LOGINS = {
  admin: "admin.demo@example.com",
  employee: "lead.demo@example.com",
  customer: "pm.demo@example.com",
};

// A real login, step 1: email a one-time 6-digit code.
// shouldCreateUser is false, so only people you've added can log in.
export async function sendCode(previous, formData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter your email address." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });

  // Too many requests is the one error worth showing. Everything else gets the same
  // answer whether or not the email has an account, so nobody can use this form
  // to find out who your customers are.
  if (error?.status === 429) return { error: "Too many codes were requested. Wait a minute and try again." };
  return { sent: true, email };
}

// Step 2: check the code they typed. Supabase allows a code once, for a short time.
export async function verifyCode(previous, formData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const token = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6,10}$/.test(token)) return { error: "Enter the code from the email. It's only numbers." };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error) {
    return { error: error.status === 429 ? "Too many tries. Wait a minute, then send a new code." : "That code is wrong or has expired. Check it, or send a new one." };
  }

  redirect("/jobs");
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
