"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DEMO_MESSAGE, getViewer } from "@/lib/viewer";
import { isId } from "@/lib/format";

const ROLES = ["admin", "employee", "customer"];
const text = (formData, name, max = 200) => String(formData.get(name) ?? "").trim().slice(0, max) || null;

// Every admin action starts here. The database checks again, so this is
// for clear messages, not the real protection.
async function adminOnly() {
  const viewer = await getViewer();
  if (viewer.isDemo) return { error: DEMO_MESSAGE };
  if (viewer.role !== "admin") return { error: "Only admins can do that." };
  return { viewer };
}

export async function createJob(previous, formData) {
  const { viewer, error } = await adminOnly();
  if (error) return { error };

  const title = text(formData, "title");
  const leadId = text(formData, "lead_id");
  if (!title) return { error: "Give the job a name." };
  if (leadId && !isId(leadId)) return { error: "Pick a lead from the list." };

  const { data, error: saveError } = await viewer.supabase
    .from("jobs")
    .insert({ title, site_address: text(formData, "site_address"), building_type: text(formData, "building_type"), lead_id: leadId })
    .select("id")
    .single();
  if (saveError) return { error: "The job couldn't be created. Try again." };

  redirect(`/jobs/${data.id}`);
}

export async function updatePerson(previous, formData) {
  const { viewer, error } = await adminOnly();
  if (error) return { error };

  const id = String(formData.get("id"));
  const role = String(formData.get("role"));
  if (!isId(id) || !ROLES.includes(role)) return { error: "Something in that form wasn't valid." };

  const { error: saveError } = await viewer.supabase
    .from("profiles")
    .update({ full_name: text(formData, "full_name"), phone: text(formData, "phone", 40), company: text(formData, "company") })
    .eq("id", id);
  if (saveError) return { error: "Those details couldn't be saved." };

  if (role !== formData.get("current_role")) {
    if (id === viewer.id) return { error: "You can't change your own role." };
    const { error: roleError } = await viewer.supabase.rpc("set_user_role", { target_user: id, new_role: role });
    if (roleError) return { error: "The role couldn't be changed." };
  }

  revalidatePath("/admin");
  return { saved: true };
}
