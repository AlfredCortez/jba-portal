import { stageIndex } from "./stages.js";

export type Lift = "unknown" | "not_needed" | "needed" | "booked";
export type Readiness = { material: boolean; lift: Lift; liftFits: boolean; siteClear: boolean; note: string };
export type Person = { id: string; name: string };

export type ScheduleJob = {
  id: string;
  title: string;
  address: string | null;
  stage: string;
  date: string | null; // the first install day, like "2026-12-29"
  days: number;
  people: Person[];
  readiness: Readiness;
};

export const NOT_CHECKED: Readiness = { material: false, lift: "unknown", liftFits: false, siteClear: false, note: "" };

export const LIFT_WORDS: Record<Lift, string> = {
  unknown: "Not decided yet",
  not_needed: "Not needed",
  needed: "Needed, not booked",
  booked: "Booked",
};

// Why an install date moved. The ids match the list the database allows.
export const REASONS = {
  rain: "Rain or wind",
  material: "Material is late",
  lift: "Lift or equipment",
  site: "Jobsite too crowded",
  crew: "Crew not available",
  customer: "Customer asked",
  other: "Something else",
} as const;
export type Reason = keyof typeof REASONS;
export const isReason = (value: unknown): value is Reason => typeof value === "string" && Object.hasOwn(REASONS, value);
export const isLift = (value: unknown): value is Lift => typeof value === "string" && Object.hasOwn(LIFT_WORDS, value);

// ---------- Dates ----------
// A date here is plain text like "2026-12-29", with no time of day. Doing the
// math in UTC keeps daylight saving from ever shifting it by a day.

const toUtc = (date: string) => new Date(`${date}T00:00:00Z`);
const toText = (date: Date) => date.toISOString().slice(0, 10);

export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = toUtc(value);
  return !Number.isNaN(parsed.getTime()) && toText(parsed) === value; // rejects Feb 30
}

export function addDays(date: string, count: number) {
  const next = toUtc(date);
  next.setUTCDate(next.getUTCDate() + count);
  return toText(next);
}

const weekday = (date: string) => toUtc(date).getUTCDay(); // 0 is Sunday
export const isWeekend = (date: string) => weekday(date) === 0 || weekday(date) === 6;
export const mondayOf = (date: string) => addDays(date, -((weekday(date) + 6) % 7));

// The days a crew is on site. A 2-day job starting Friday finishes on Monday.
export function workDays(start: string, count: number) {
  const days = [start];
  while (days.length < count) {
    let next = addDays(days[days.length - 1], 1);
    while (isWeekend(next)) next = addDays(next, 1);
    days.push(next);
  }
  return days;
}

export const today = (now = new Date()) => now.toLocaleDateString("en-CA", { timeZone: "America/New_York" });

// ---------- Is it ready? ----------

export const isDone = (job: { stage: string }) => stageIndex(job.stage) >= stageIndex("installed");

// Approved, not installed yet, and no date picked.
export const needsDate = (job: ScheduleJob) => !job.date && !isDone(job) && stageIndex(job.stage) >= stageIndex("approved");

// Everything still in the way of sending a crew. An empty list means ready.
export function blockers({ material, lift, liftFits, siteClear }: Readiness) {
  const list: string[] = [];
  if (!material) list.push("Waiting on material");
  if (lift === "unknown") list.push("Lift not decided");
  if (lift === "needed") list.push("Lift not booked");
  if ((lift === "needed" || lift === "booked") && !liftFits) list.push("Lift access not checked");
  if (!siteClear) list.push("Site not confirmed clear");
  return list;
}

// A booked lift and a clear site were promised for one day. On a new day they
// have to be confirmed again. Material that has arrived is still here.
export const forNewDate = (ready: Readiness): Readiness => ({
  ...ready,
  siteClear: false,
  lift: ready.lift === "booked" ? "needed" : ready.lift,
});

export type Clash = { person: string; day: string; other: ScheduleJob };

// People booked on two jobs on the same day, listed under each of those jobs.
export function findClashes(jobs: ScheduleJob[]) {
  const clashes = new Map<string, Clash[]>();
  const booked = new Map<string, { job: ScheduleJob; person: Person }[]>(); // "person|day" → jobs

  for (const job of jobs) {
    if (!job.date || isDone(job)) continue;
    for (const day of workDays(job.date, job.days)) {
      for (const person of job.people) {
        const key = `${person.id}|${day}`;
        for (const earlier of booked.get(key) ?? []) {
          clashes.set(job.id, [...(clashes.get(job.id) ?? []), { person: person.name, day, other: earlier.job }]);
          clashes.set(earlier.job.id, [...(clashes.get(earlier.job.id) ?? []), { person: person.name, day, other: job }]);
        }
        booked.set(key, [...(booked.get(key) ?? []), { job, person }]);
      }
    }
  }
  return clashes;
}

// How often each reason moved a date, most common first.
export function countReasons(changes: { reason: Reason }[]) {
  const counts = new Map<Reason, number>();
  for (const { reason } of changes) counts.set(reason, (counts.get(reason) ?? 0) + 1);
  return [...counts].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count);
}

export const directionsTo = (address: string) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
export const driveBetween = (from: string, to: string) => `${directionsTo(to)}&origin=${encodeURIComponent(from)}`;
