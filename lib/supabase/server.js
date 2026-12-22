import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// A Supabase connection for code that runs on the server.
// It reads the visitor's login from their cookies, so the database
// knows who is asking and applies the right rules.
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Pages can't save cookies. That's fine: proxy.js keeps the login fresh.
        }
      },
    },
  });
}
