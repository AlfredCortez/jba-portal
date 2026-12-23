"use server";

import { revalidatePath } from "next/cache";
import { isId } from "@/lib/format";
import { isDate, isLift, isReason, type Readiness } from "@/lib/schedule";
import { DEMO_MESSAGE, getViewer } from "@/lib/viewer";

export type SaveResult = { ok: true } | { ok: false; error: string };
export type DateChange = { from: string | null; to: string | null; days: number; reason: string | null };

const no = (error: string): SaveResult => ({ ok: false, error });

// The database raises these words; people get a sentence.
const DATE_ERRORS: Record<string, string> = {
  date_changed: "Someone else just changed this date, so yours wasn't saved. The calendar now shows the latest.",
  reason_needed: "Pick why the date is moving.",
  not_allowed: "You don't have permission to change this job.",
};

async function adminOnly() {
  const { supabase, role, isDemo } = await getViewer();
  if (isDemo) return { error: DEMO_MESSAGE };
  if (role !== "admin") return { error: "Only admins can change the schedule." };
  return { supabase };
}

// Sets, moves or clears an install date. The database checks that the date on
// this person's screen is still the current one, and records why it moved.
export async function saveDate(jobId: string, change: DateChange): Promise<SaveResult> {
  const { supabase, error } = await adminOnly();
  if (!supabase) return no(error);

  const { from, to, days, reason } = change;
  const goodDates = [from, to].every((date) => date === null || isDate(date));
  if (!isId(jobId) || !goodDates || !Number.isInteger(days) || days < 1 || days > 30 || (reason !== null && !isReason(reason))) {
    return no("Something in that form wasn't valid.");
  }

  const { error: saveError } = await supabase.rpc("schedule_job", { job: jobId, seen_date: from, new_date: to, days, why: reason });
  revalidatePath("/schedule");
  revalidatePath("/board");
  revalidatePath("/jobs");
  revalidatePath(`/jobs/${jobId}`);
  return saveError ? no(DATE_ERRORS[saveError.message] ?? "That date couldn't be saved. Try again.") : { ok: true };
}

export async function saveReadiness(jobId: string, ready: Readiness): Promise<SaveResult> {
  const { supabase, error } = await adminOnly();
  if (!supabase) return no(error);
  if (!isId(jobId) || !isLift(ready?.lift)) return no("Something in that form wasn't valid.");

  const { error: saveError } = await supabase.from("job_readiness").upsert({
    job_id: jobId,
    material_ready: ready.material === true,
    lift: ready.lift,
    lift_fits: ready.liftFits === true,
    site_clear: ready.siteClear === true,
    note: String(ready.note ?? "").trim().slice(0, 500) || null,
  });
  revalidatePath("/schedule");
  return saveError ? no("The checklist couldn't be saved. Try again.") : { ok: true };
}
