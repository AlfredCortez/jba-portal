import Link from "next/link";
import DemoBanner from "@/components/DemoBanner";
import LiveRefresh from "@/components/LiveRefresh";
import Logo from "@/components/Logo";
import SiteHeader from "@/components/SiteHeader";
import StageTracker from "@/components/StageTracker";
import { count, greeting, money } from "@/lib/format";
import { stageColor, stageIndex } from "@/lib/stages";
import { getViewer } from "@/lib/viewer";

export const metadata = { title: "Jobs" };

const HOUR = 60 * 60;

export default async function JobsPage() {
  const viewer = await getViewer();
  const { supabase, isDemo, role } = viewer;

  // No filtering needed here: the database rules only return what this person may see.
  // Crew get no invoices back at all, and customers never see drafts.
  const [{ data: jobs, error }, { data: photos }, { data: unpaid }] = await Promise.all([
    supabase.from("jobs").select("id, title, site_address, stage, scheduled_for, job_stage_dates (stage, reached_on)").order("created_at"),
    supabase.from("job_photos").select("job_id, storage_path, caption").order("taken_on", { ascending: false }),
    supabase.from("invoices").select("job_id, amount_cents").eq("status", "sent"),
  ]);

  // Newest photo for each job. Photos are private, so each gets a link that expires in an hour.
  const coverPath = {};
  for (const photo of photos ?? []) coverPath[photo.job_id] ??= photo.storage_path;
  const paths = Object.values(coverPath);
  const { data: links } = paths.length
    ? await supabase.storage.from("job-photos").createSignedUrls(paths, HOUR)
    : { data: [] };
  const urlFor = Object.fromEntries((links ?? []).map((l) => [l.path, l.signedUrl]));

  // Unpaid invoices, added up per job so each card can show a "Payment due" tag.
  const dueByJob = {};
  for (const inv of unpaid ?? []) dueByJob[inv.job_id] = (dueByJob[inv.job_id] ?? 0) + inv.amount_cents;
  const unpaidCount = (unpaid ?? []).filter((inv) => inv.amount_cents > 0).length; // credits aren't bills

  const firstName = viewer.name?.split(" ")[0];
  const summary =
    role === "customer"
      ? unpaidCount ? `${count(unpaidCount, "invoice")} ready to pay.` : "You're all caught up."
      : role === "admin"
        ? unpaidCount ? `${count(unpaidCount, "invoice")} waiting on payment.` : "No invoices waiting on payment."
        : jobs?.length ? `You're on ${count(jobs.length, "job")}.` : "";

  return (
    <>
      <SiteHeader viewer={viewer} />
      <LiveRefresh />
      <main className="jobs">
        <header className="welcome">
          <h1>{greeting()}{firstName && `, ${firstName}`}</h1>
          {summary && <p className="muted">{summary}</p>}
        </header>

        <DemoBanner show={isDemo} />
        {error && <p className="error">Jobs couldn't load. Refresh the page to try again.</p>}

        {jobs?.length === 0 && (
          <section className="card empty">
            <Logo className="empty-logo" />
            <h2>No jobs yet?</h2>
            <p className="muted">
              {role === "customer"
                ? "When JBA adds you to a job, you'll see its progress, photos, quotes and invoices here."
                : role === "admin"
                  ? "Create your first job from the Admin page."
                  : "When you're put on a job's crew, it will show up here."}
            </p>
            <p>Questions? Call <a href="tel:+18882804331">1-888-280-4331</a></p>
          </section>
        )}

        {jobs?.length > 0 && <h2 className="list-title">Your jobs <span className="muted">({jobs.length})</span></h2>}
        <ul className="job-list">
          {jobs?.map((job) => {
            const cover = urlFor[coverPath[job.id]];
            return (
              <li key={job.id} className="card job-card" style={{ borderLeftColor: stageColor(stageIndex(job.stage)) }}>
                {/* The photo repeats the title link, so screen readers skip it. */}
                <Link href={`/jobs/${job.id}`} className="job-thumb" tabIndex={-1} aria-hidden="true">
                  {cover ? <img src={cover} alt="" loading="lazy" /> : <Logo className="thumb-logo" />}
                </Link>
                <div className="job-body">
                  <div className="job-title-row">
                    <h2><Link href={`/jobs/${job.id}`}>{job.title}</Link></h2>
                    {dueByJob[job.id] > 0 && <span className="due-tag">Payment due · {money(dueByJob[job.id])}</span>}
                  </div>
                  <p className="muted">{job.site_address}</p>
                  <StageTracker stage={job.stage} dates={job.job_stage_dates} />
                </div>
              </li>
            );
          })}
        </ul>
      </main>
    </>
  );
}
