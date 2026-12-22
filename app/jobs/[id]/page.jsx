import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import StageTracker from "@/components/StageTracker";
import { createClient } from "@/lib/supabase/server";
import { day, isId, money, STATUS_WORDS } from "@/lib/format";
import AdminControls from "./AdminControls";
import PhotoUpload from "./PhotoUpload";

export const metadata = { title: "Job" };

const HOUR = 60 * 60;

export default async function JobPage({ params }) {
  const { id } = await params;
  if (!isId(id)) notFound();

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/login");
  const { data: me } = await supabase.from("profiles").select("role").eq("id", auth.claims.sub).single();
  const role = me?.role;

  // If the rules say this person can't see the job, it simply doesn't come back.
  const { data: job } = await supabase
    .from("jobs")
    .select("id, title, site_address, building_type, stage, lead_id, scheduled_for, job_stage_dates (stage, reached_on)")
    .eq("id", id)
    .maybeSingle();
  if (!job) notFound();

  // Ask for everything at once. Each person only gets back what the rules allow:
  // crew get no quotes or invoices, customers get no drafts.
  const [team, photos, quotes, invoices, contacts, crewOptions] = await Promise.all([
    supabase.rpc("job_team", { job: id }),
    supabase.from("job_photos").select("id, storage_path, caption, taken_on").eq("job_id", id).order("taken_on", { ascending: false }),
    supabase.from("quotes").select("id, number, amount_cents, status, issued_on, pdf_path").eq("job_id", id).order("created_at"),
    supabase.from("invoices").select("id, number, kind, amount_cents, status, issued_on, due_on, paid_on, pdf_path").eq("job_id", id).order("created_at"),
    role === "admin" ? supabase.from("job_contacts").select("title, profiles (full_name, phone, company)").eq("job_id", id) : { data: [] },
    role === "admin" ? supabase.from("profiles").select("id, full_name").in("role", ["admin", "employee"]).order("full_name") : { data: [] },
  ]);

  // Private files need a short-lived link to open. These stop working after an hour.
  const photoPaths = (photos.data ?? []).map((p) => p.storage_path);
  const { data: photoLinks } = photoPaths.length
    ? await supabase.storage.from("job-photos").createSignedUrls(photoPaths, HOUR)
    : { data: [] };
  const photoUrl = Object.fromEntries((photoLinks ?? []).map((l) => [l.path, l.signedUrl]));

  const documentPaths = [...(quotes.data ?? []), ...(invoices.data ?? [])].map((d) => d.pdf_path).filter(Boolean);
  const { data: documentLinks } = documentPaths.length
    ? await supabase.storage.from("job-documents").createSignedUrls(documentPaths, HOUR)
    : { data: [] };
  const documentUrl = Object.fromEntries((documentLinks ?? []).map((l) => [l.path, l.signedUrl]));

  const canUpload = role === "admin" || role === "employee";
  const showPrices = role !== "employee";

  return (
    <main className="jobs">
      <Link href="/jobs" className="back">← All jobs</Link>

      <section className="card">
        <h1>{job.title}</h1>
        <p className="muted">{job.site_address}{job.building_type && ` · ${job.building_type}`}</p>
        {job.scheduled_for && <p>Install date: <b>{day(job.scheduled_for)}</b></p>}
        <StageTracker stage={job.stage} dates={job.job_stage_dates} />
      </section>

      {role === "admin" && <AdminControls job={job} crewOptions={crewOptions.data ?? []} />}

      <div className="detail-grid">
        <section className="card stack">
          <h2>Your JBA contact</h2>
          {team.data?.length ? (
            <ul className="people">
              {team.data.map((person) => (
                <li key={person.full_name}>
                  <b>{person.full_name}</b>{person.is_lead && " (lead)"}
                  {person.phone && <a href={`tel:${person.phone}`}>{person.phone}</a>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">A lead hasn't been picked yet. Call the office at 1-888-280-4331.</p>
          )}
        </section>

        {role === "admin" && (
          <section className="card stack">
            <h2>Customers on this job</h2>
            {contacts.data?.length ? (
              <ul className="people">
                {contacts.data.map((c, i) => (
                  <li key={i}>
                    <b>{c.profiles?.full_name}</b>{c.title && ` · ${c.title}`}
                    <span className="muted">{c.profiles?.company}</span>
                    {c.profiles?.phone && <a href={`tel:${c.profiles.phone}`}>{c.profiles.phone}</a>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">No customers added yet.</p>
            )}
          </section>
        )}
      </div>

      <section className="card stack">
        <h2>Photos</h2>
        {photos.data?.length ? (
          <ul className="photos">
            {photos.data.map((photo) => (
              <li key={photo.id}>
                {photoUrl[photo.storage_path] && (
                  <a href={photoUrl[photo.storage_path]} target="_blank" rel="noreferrer">
                    <img src={photoUrl[photo.storage_path]} alt={photo.caption ?? "Job photo"} loading="lazy" />
                  </a>
                )}
                <span>{photo.caption}</span>
                <span className="muted">{day(photo.taken_on)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No photos yet.</p>
        )}
        {canUpload && <PhotoUpload jobId={job.id} />}
      </section>

      {showPrices && (
        <div className="detail-grid">
          <section className="card stack">
            <h2>Quotes</h2>
            {quotes.data?.length ? (
              <table>
                <thead><tr><th>Quote</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead>
                <tbody>
                  {quotes.data.map((q) => (
                    <tr key={q.id}>
                      <td>{documentUrl[q.pdf_path] ? <a href={documentUrl[q.pdf_path]} target="_blank" rel="noreferrer">{q.number}</a> : q.number}</td>
                      <td>{money(q.amount_cents)}</td>
                      <td><span className={`status ${q.status}`}>{STATUS_WORDS[q.status]}</span></td>
                      <td>{day(q.issued_on)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="muted">No quotes yet.</p>
            )}
          </section>

          <section className="card stack">
            <h2>Invoices</h2>
            {invoices.data?.length ? (
              <table>
                <thead><tr><th>Invoice</th><th>Amount</th><th>Status</th><th>Due</th></tr></thead>
                <tbody>
                  {invoices.data.map((inv) => (
                    <tr key={inv.id}>
                      <td>
                        {documentUrl[inv.pdf_path] ? <a href={documentUrl[inv.pdf_path]} target="_blank" rel="noreferrer">{inv.number}</a> : inv.number}
                        <span className="muted"> · {inv.kind}</span>
                      </td>
                      <td>{money(inv.amount_cents)}</td>
                      <td><span className={`status ${inv.status}`}>{STATUS_WORDS[inv.status]}</span></td>
                      <td>{inv.status === "paid" ? `Paid ${day(inv.paid_on)}` : day(inv.due_on)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="muted">No invoices yet.</p>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
