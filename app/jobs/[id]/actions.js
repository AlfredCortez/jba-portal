"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { stages } from "@/lib/stages";
import { isId } from "@/lib/format";

// Admin only: change the lead and the step. The database rules double-check
// that the person is an admin, so this can't be used by anyone else.
export async function updateJob(previous, formData) {
  const id = String(formData.get("id"));
  const leadId = String(formData.get("lead_id") ?? "");
  const stage = String(formData.get("stage"));

  if (!isId(id) || (leadId && !isId(leadId)) || !stages.some((s) => s.id === stage)) {
    return { error: "Something in that form wasn't valid." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("jobs")
    .update({ lead_id: leadId || null, stage })
    .eq("id", id)
    .select("id");

  if (error) return { error: "That couldn't be saved. The lead must be an employee or admin." };
  if (!data?.length) return { error: "You don't have permission to change this job." };

  revalidatePath(`/jobs/${id}`);
  revalidatePath("/jobs");
  return { saved: true };
}
