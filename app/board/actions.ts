"use server";

import { revalidatePath } from "next/cache";
import { isStage } from "@/lib/board";
import { isId } from "@/lib/format";
import { DEMO_MESSAGE, getViewer } from "@/lib/viewer";

export type MoveResult = { ok: true } | { ok: false; error: string };

// Moves one job to another step. "from" is the step the admin saw on their screen.
// If the job isn't on that step anymore, someone else got there first, and we
// stop instead of quietly undoing their change.
export async function moveJob(id: string, from: string, to: string): Promise<MoveResult> {
  const { supabase, role, isDemo } = await getViewer();
  if (isDemo) return { ok: false, error: DEMO_MESSAGE };
  if (role !== "admin") return { ok: false, error: "Only admins can move jobs." };
  if (!isId(id) || !isStage(from) || !isStage(to)) return { ok: false, error: "That move wasn't valid." };

  const { data, error } = await supabase.from("jobs").update({ stage: to }).eq("id", id).eq("stage", from).select("id");
  if (error) return { ok: false, error: error.code === "23514" ? "This job still has money owed, so it can't be Paid in full yet." : "That move couldn't be saved. Try again." };

  revalidatePath("/board");
  revalidatePath("/jobs");
  revalidatePath(`/jobs/${id}`);

  if (!data?.length) return { ok: false, error: "Someone else just changed that job, so your move wasn't saved. The board now shows the latest." };
  return { ok: true };
}
