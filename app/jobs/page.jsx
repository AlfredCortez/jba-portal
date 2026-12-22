import Link from "next/link";
import { redirect } from "next/navigation";
import StageTracker from "@/components/StageTracker";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../actions";

export const metadata = { title: "Jobs" };

const ROLE_NAMES = { admin: "Admin", employee: "Crew", customer: "Customer" };

export default async function JobsPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");

  const { data: me } = await supabase.from("profiles").select("full_name, role").eq("id", data.claims.sub).single();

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
          <p>{me?.full_name} · {ROLE_NAMES[me?.role]}</p>
        </div>
        <form action={signOut}><button className="button light">Log out</button></form>
      </header>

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
