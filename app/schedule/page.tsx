import Link from "next/link";
import { notFound } from "next/navigation";
import DemoBanner from "@/components/DemoBanner";
import SiteHeader from "@/components/SiteHeader";
import { NOT_CHECKED, type Person, type Readiness, type Reason, type ScheduleJob, today } from "@/lib/schedule";
import { getViewer } from "@/lib/viewer";
import CrewSchedule from "./CrewSchedule";
import Schedule, { type PastChange } from "./Schedule";

export const metadata = { title: "Schedule" };

export default async function SchedulePage() {
  const viewer = await getViewer();
  if (viewer.role !== "admin" && viewer.role !== "employee") notFound();
  const { supabase } = viewer;

  // Crew only get their own jobs back, and no date history. The rules see to that.
  const [jobs, crew, people, ready, history] = await Promise.all([
    supabase.from("jobs").select("id, title, site_address, stage, scheduled_for, install_days, lead_id"),
    supabase.from("job_crew").select("job_id, employee_id"),
    supabase.from("profiles").select("id, full_name").neq("role", "customer"),
    supabase.from("job_readiness").select("job_id, material_ready, lift, lift_fits, site_clear, note"),
    supabase.from("schedule_changes").select("id, job_id, from_date, to_date, reason").order("changed_at", { ascending: false }).order("id", { ascending: false }).limit(500),
  ]);

  const nameOf = new Map<string, string>((people.data ?? []).map((p) => [p.id, p.full_name ?? "Someone"]));
  const readinessOf = new Map<string, Readiness>(
    (ready.data ?? []).map((r) => [r.job_id, { material: r.material_ready, lift: r.lift, liftFits: r.lift_fits, siteClear: r.site_clear, note: r.note ?? "" }]),
  );

  const list: ScheduleJob[] = (jobs.data ?? []).map((job) => {
    const ids = new Set<string>([job.lead_id, ...(crew.data ?? []).filter((c) => c.job_id === job.id).map((c) => c.employee_id)].filter(Boolean));
    const team: Person[] = [...ids].map((id) => ({ id, name: nameOf.get(id) ?? "Someone" }));
    return {
      id: job.id,
      title: job.title,
      address: job.site_address,
      stage: job.stage,
      date: job.scheduled_for,
      days: job.install_days,
      people: team,
      readiness: readinessOf.get(job.id) ?? NOT_CHECKED,
    };
  });
  const changes: PastChange[] = (history.data ?? []).map((h) => ({ id: h.id, jobId: h.job_id, from: h.from_date, to: h.to_date, reason: h.reason as Reason }));

  return (
    <>
      <SiteHeader viewer={viewer} />
      <main className="board-page">
        <Link href="/jobs" className="back">← All jobs</Link>
        {jobs.error || ready.error ? (
          <p className="error">The schedule couldn&apos;t load. Refresh the page to try again.</p>
        ) : viewer.role === "admin" ? (
          <Schedule jobs={list} changes={changes} today={today()} isDemo={viewer.isDemo} banner={<DemoBanner show={viewer.isDemo} />} />
        ) : (
          <CrewSchedule jobs={list} today={today()} />
        )}
      </main>
    </>
  );
}
