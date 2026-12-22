import { createBrowserClient } from "@supabase/ssr";

// A Supabase connection for code that runs in the visitor's browser,
// such as uploading a photo. It uses the same login, so the same rules apply.
export function createClient() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}
