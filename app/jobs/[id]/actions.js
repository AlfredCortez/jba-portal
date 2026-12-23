"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { stages } from "@/lib/stages";
import { isId } from "@/lib/format";

// Admin only: change the lead and the step. The database rules double-check
// that the person is an admin, so this can't be used by anyone else.
export async function updateJob(previous, formData) {
  const { getViewer, DEMO_MESSAGE } = await import("@/lib/viewer");
  if ((await getViewer()).isDemo) return { error: DEMO_MESSAGE };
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

  if (error) return { error: error.code === "23514" ? "This job still has money owed, so it can't be Paid in full yet." : "That couldn't be saved. The lead must be an employee or admin." };
  if (!data?.length) return { error: "You don't have permission to change this job." };

  revalidatePath(`/jobs/${id}`);
  revalidatePath("/jobs");
  return { saved: true };
}

// ---------- Who is on the job ----------

async function adminClient(jobId) {
  const { getViewer, DEMO_MESSAGE } = await import("@/lib/viewer");
  const viewer = await getViewer();
  if (viewer.isDemo) return { error: DEMO_MESSAGE };
  if (viewer.role !== "admin") return { error: "Only admins can do that." };
  if (!isId(jobId)) return { error: "That job wasn't found." };
  return { supabase: viewer.supabase };
}

export async function addPerson(previous, formData) {
  const jobId = String(formData.get("job_id"));
  const personId = String(formData.get("person_id"));
  const kind = formData.get("kind"); // "contact" or "crew"
  const { supabase, error } = await adminClient(jobId);
  if (error) return { error };
  if (!isId(personId)) return { error: "Pick someone from the list." };

  const row =
    kind === "crew"
      ? { job_id: jobId, employee_id: personId, show_to_customer: formData.get("show_to_customer") === "on" }
      : { job_id: jobId, customer_id: personId, title: String(formData.get("title") ?? "").trim().slice(0, 80) || null };

  const { error: saveError } = await supabase.from(kind === "crew" ? "job_crew" : "job_contacts").insert(row);
  if (saveError) return { error: saveError.code === "23505" ? "They're already on this job." : "They couldn't be added." };

  revalidatePath(`/jobs/${jobId}`);
  return { saved: true };
}

export async function removePerson(formData) {
  const jobId = String(formData.get("job_id"));
  const personId = String(formData.get("person_id"));
  const kind = formData.get("kind");
  const { supabase, error } = await adminClient(jobId);
  if (error || !isId(personId)) return;

  const table = kind === "crew" ? "job_crew" : "job_contacts";
  const column = kind === "crew" ? "employee_id" : "customer_id";
  await supabase.from(table).delete().eq("job_id", jobId).eq(column, personId);
  revalidatePath(`/jobs/${jobId}`);
}

// ---------- Quote and invoice status ----------

const STATUSES = {
  quotes: ["draft", "sent", "accepted", "declined"],
  invoices: ["draft", "sent", "paid", "void"],
};

export async function setStatus(previous, formData) {
  const jobId = String(formData.get("job_id"));
  const table = String(formData.get("table"));
  const id = String(formData.get("id"));
  const status = String(formData.get("status"));
  const { supabase, error } = await adminClient(jobId);
  if (error) return { error };
  if (!STATUSES[table]?.includes(status) || !isId(id)) return { error: "That status isn't allowed." };

  const changes = { status };
  if (table === "invoices") changes.paid_on = status === "paid" ? new Date().toLocaleDateString("en-CA") : null;
  if (status === "sent") changes.issued_on = new Date().toLocaleDateString("en-CA");

  const { error: saveError } = await supabase.from(table).update(changes).eq("id", id).eq("job_id", jobId);
  if (saveError) return { error: "The status couldn't be changed." };

  revalidatePath(`/jobs/${jobId}`);
  return { saved: true };
}
