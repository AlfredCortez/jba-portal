import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// The sign-in link in the email lands here with a one-time code in the address.
// We swap that code for a real login, then send the person to their jobs.
export async function GET(request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}/jobs`);
  }

  // Link was old, already used, or opened in a different browser.
  return NextResponse.redirect(`${origin}/login?link=expired`);
}
