import Link from "next/link";
import { notFound } from "next/navigation";
import DemoBanner from "@/components/DemoBanner";
import SiteHeader from "@/components/SiteHeader";
import type { BoardJob } from "@/lib/board";
import { getViewer } from "@/lib/viewer";
import Board from "./Board";

export const metadata = { title: "Job board" };

export default async function BoardPage() {
  const viewer = await getViewer();
  if (viewer.role !== "admin") notFound();
  const { supabase } = viewer;

  const [jobs, people, unpaid] = await Promise.all([
    supabase.from("jobs").select("id, title, site_address, stage, scheduled_for, lead_id"),
    supabase.from("profiles").select("id, full_name").neq("role", "customer"),
    supabase.from("invoices").select("job_id, amount_cents").eq("status", "sent"),
  ]);

  const nameOf = new Map<string, string | null>((people.data ?? []).map((p) => [p.id, p.full_name]));
  const due = new Map<string, number>();
  for (const { job_id, amount_cents } of unpaid.data ?? []) due.set(job_id, (due.get(job_id) ?? 0) + amount_cents);

  const cards: BoardJob[] = (jobs.data ?? []).map((job) => ({
    id: job.id,
    title: job.title,
    address: job.site_address,
    stage: job.stage,
    scheduledFor: job.scheduled_for,
    lead: nameOf.get(job.lead_id) ?? null,
    dueCents: due.get(job.id) ?? 0,
  }));

  return (
    <>
      <SiteHeader viewer={viewer} />
      <main className="board-page">
        <Link href="/jobs" className="back">← All jobs</Link>
        {jobs.error ? (
          <p className="error">The board couldn't load. Refresh the page to try again.</p>
        ) : (
          <Board jobs={cards} isDemo={viewer.isDemo} banner={<DemoBanner show={viewer.isDemo} />} />
        )}
      </main>
    </>
  );
}
