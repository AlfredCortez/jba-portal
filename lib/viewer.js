import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

import { DEMO_MESSAGE } from "@/lib/viewer-shared";

export { DEMO_MESSAGE };

// Who is looking at this page? Sends them to the login page if nobody is logged in.
export async function getViewer() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");

  const { sub: id, email } = data.claims;
  const { data: profile } = await supabase.from("profiles").select("full_name, role").eq("id", id).single();

  return {
    supabase,
    id,
    name: profile?.full_name,
    role: profile?.role,
    // Only for showing a friendly message. The database enforces the real rule.
    isDemo: String(email ?? "").endsWith(".demo@example.com"),
  };
}
