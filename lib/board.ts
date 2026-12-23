import { money } from "./format.js";
import { stageColor, stageIndex, stages } from "./stages.js";

// What one card on the board needs to know.
export type BoardJob = {
  id: string;
  title: string;
  address: string | null;
  stage: string;
  scheduledFor: string | null;
  lead: string | null;
  dueCents: number;
};

export type Column = { id: string; label: string; color: string; jobs: BoardJob[] };

export const stageLabel = (id: string) => stages[stageIndex(id)]?.label ?? id;

export const isStage = (id: unknown): id is string => typeof id === "string" && stageIndex(id) !== -1;

// Soonest install date first. Jobs with no date go after those, by name.
function bySchedule(a: BoardJob, b: BoardJob) {
  if (a.scheduledFor !== b.scheduledFor) {
    if (!a.scheduledFor) return 1;
    if (!b.scheduledFor) return -1;
    return a.scheduledFor < b.scheduledFor ? -1 : 1;
  }
  return a.title.localeCompare(b.title);
}

// Sorts jobs into the 8 steps. Empty steps still get a column to drop into.
export function buildColumns(jobs: BoardJob[]): Column[] {
  return stages.map(({ id, label }, i) => ({
    id,
    label,
    color: stageColor(i),
    jobs: jobs.filter((job) => job.stage === id).sort(bySchedule),
  }));
}

// Returns a new list with one job moved. The original list is left alone,
// which is how React notices that something changed.
export const withMove = (jobs: BoardJob[], id: string, stage: string) =>
  jobs.map((job) => (job.id === id ? { ...job, stage } : job));

// Why a move isn't allowed, or null if it's fine. The database has the same
// rule (sql/10), so this is only here to answer right away.
export const whyNot = (job: BoardJob, to: string) =>
  to === "paid_in_full" && job.dueCents > 0
    ? `${job.title} can't move to Paid in full yet. ${money(job.dueCents)} is still owed.`
    : null;

export function describeMove(job: BoardJob, to: string) {
  const moved = `${job.title} moved to ${stageLabel(to)}.`;
  return to === "paid_in_full" && job.dueCents < 0 ? `${moved} You still owe them ${money(-job.dueCents)}.` : moved;
}
