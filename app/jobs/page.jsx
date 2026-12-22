import Link from "next/link";
import DemoBanner from "@/components/DemoBanner";
import StageTracker from "@/components/StageTracker";
import { getViewer } from "@/lib/viewer";
import { signOut } from "../actions";

export const metadata = { title: "Jobs" };

const ROLE_NAMES = { admin: "Admin", employee: "Crew", customer: "Customer" };

export default async function JobsPage() {
  const { supabase, name, role, isDemo } = await getViewer();

  // No filtering needed here: the database rules only return jobs this person may see.
  const { data: jobs, error } = await supabase
    .from("jobs")
    .select("id, title, site_address, stage, scheduled_for, job_stage_dates (stage, reached_on)")
    .order("created_at");

  return (
    <main className="jobs">
      <header className="top">
        <div>
          <h1>Jobs</h1>
          <p>{name} · {ROLE_NAMES[role]}</p>
        </div>
        <div className="button-row">
          {role === "admin" && <Link className="button" href="/admin">Admin</Link>}
          <form action={signOut}><button className="button light">Log out</button></form>
        </div>
      </header>

      <DemoBanner show={isDemo} />
      {error && <p className="error">Jobs couldn't load. Refresh the page to try again.</p>}
      {jobs?.length === 0 && <p>No jobs yet. When you're added to one, it will show up here.</p>}

      <ul className="job-list">
        {jobs?.map((job) => (
          <li key={job.id} className="card">
            <h2><Link href={`/jobs/${job.id}`}>{job.title}</Link></h2>
            <p className="muted">{job.site_address}</p>
            <StageTracker stage={job.stage} dates={job.job_stage_dates} />
          </li>
        ))}
      </ul>
    </main>
  );
}
