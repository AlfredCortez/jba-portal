import Link from "next/link";
import { notFound } from "next/navigation";
import DemoBanner from "@/components/DemoBanner";
import LiveRefresh from "@/components/LiveRefresh";
import Logo from "@/components/Logo";
import SiteHeader from "@/components/SiteHeader";
import StageTracker from "@/components/StageTracker";
import { stageColor, stageIndex } from "@/lib/stages";
import { getViewer } from "@/lib/viewer";
import { balance, isCredit, openCredit } from "@/lib/billing";
import { day, isId, money, STATUS_WORDS } from "@/lib/format";
import AdminControls from "./AdminControls";
import DocumentForm from "./DocumentForm";
import ManagePeople from "./ManagePeople";
import PayButton from "./PayButton";
import PhotoUpload from "./PhotoUpload";
import StatusPicker from "./StatusPicker";

export const metadata = { title: "Job" };

const HOUR = 60 * 60;

function PdfLink({ url }) {
  if (!url) return <span className="muted">None</span>;
  return <a href={url} target="_blank" rel="noreferrer">View</a>;
}

export default async function JobPage({ params, searchParams }) {
  const { id } = await params;
  const { payment } = await searchParams;
  if (!isId(id)) notFound();

  const viewer = await getViewer();
  const { supabase, role, isDemo } = viewer;

  // If the rules say this person can't see the job, it simply doesn't come back.
  const { data: job } = await supabase
    .from("jobs")
    .select("id, title, site_address, building_type, stage, lead_id, scheduled_for, job_stage_dates (stage, reached_on)")
    .eq("id", id)
    .maybeSingle();
  if (!job) notFound();

  // Ask for everything at once. Each person only gets back what the rules allow:
  // crew get no quotes or invoices, customers get no drafts.
  const isAdmin = role === "admin";
  const [team, photos, quotes, invoices, contacts, crew, everyone] = await Promise.all([
    supabase.rpc("job_team", { job: id }),
    supabase.from("job_photos").select("id, storage_path, caption, taken_on").eq("job_id", id).order("taken_on", { ascending: false }),
    supabase.from("quotes").select("id, number, amount_cents, status, issued_on, pdf_path").eq("job_id", id).order("created_at"),
    supabase.from("invoices").select("id, number, kind, amount_cents, status, issued_on, due_on, paid_on, pdf_path").eq("job_id", id).order("created_at"),
    isAdmin ? supabase.from("job_contacts").select("customer_id, title, profiles (full_name, phone, company)").eq("job_id", id) : { data: [] },
    isAdmin ? supabase.from("job_crew").select("employee_id, show_to_customer, profiles (full_name, phone)").eq("job_id", id) : { data: [] },
    isAdmin ? supabase.from("profiles").select("id, full_name, company, role").order("full_name") : { data: [] },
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

  const people = everyone.data ?? [];
  const crewOptions = people.filter((p) => p.role !== "customer");
  const customerOptions = people.filter((p) => p.role === "customer");
  const contactsOnJob = (contacts.data ?? []).map((c) => ({ id: c.customer_id, ...c.profiles, note: [c.title, c.profiles?.company].filter(Boolean).join(", ") }));
  const crewOnJob = (crew.data ?? []).map((c) => ({ id: c.employee_id, ...c.profiles, note: c.show_to_customer ? "phone shown to customer" : "" }));

  const credit = openCredit(invoices.data ?? []);
  const owed = balance(invoices.data ?? []);

  const canUpload = role === "admin" || role === "employee";
  const showPrices = role !== "employee";

  return (
    <>
    <SiteHeader viewer={viewer} />
    <LiveRefresh />
    <main className="jobs">
      <Link href="/jobs" className="back">← All jobs</Link>
      <DemoBanner show={isDemo} />
      {payment === "success" && (
        <p className="notice" role="status">Payment received, thank you. It can take a few seconds to show as Paid. Refresh if it hasn't.</p>
      )}
      {payment === "cancelled" && <p className="notice" role="status">Payment cancelled. Nothing was charged.</p>}

      <section className="card job-card" style={{ borderLeftColor: stageColor(stageIndex(job.stage)) }}>
        <div className="job-head">
          <div className="stack">
            <h1>{job.title}</h1>
            <p className="muted">{job.site_address}{job.building_type && ` · ${job.building_type}`}</p>
            {job.scheduled_for && <p>Install date: <b>{day(job.scheduled_for)}</b></p>}
          </div>
          <div className="contact-box">
            <h2 className="contact-title"><Logo />Your JBA contact</h2>
            {team.data?.length ? (
              <ul className="people">
                {team.data.map((person) => (
                  <li key={person.full_name}>
                    <span><b>{person.full_name}</b>{person.is_lead && " (lead)"}</span>
                    {person.phone && <a href={`tel:${person.phone}`}>{person.phone}</a>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">A lead hasn't been picked yet. Call the office at 1-888-280-4331.</p>
            )}
          </div>
        </div>
        <StageTracker stage={job.stage} dates={job.job_stage_dates} />
      </section>

      {isAdmin && <AdminControls job={job} crewOptions={crewOptions} />}

      {isAdmin && (
        <div className="detail-grid">
          <ManagePeople jobId={job.id} kind="contact" onJob={contactsOnJob} everyone={customerOptions} />
          <ManagePeople jobId={job.id} kind="crew" onJob={crewOnJob} everyone={crewOptions.filter((p) => p.id !== job.lead_id)} />
        </div>
      )}

      <section className={`card ${canUpload ? "photo-area" : "stack"}`}>
        <div className="stack">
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
        </div>
        {canUpload && <PhotoUpload jobId={job.id} isDemo={isDemo} />}
      </section>

      {showPrices && (
        // Admins get full width for the forms. Customers only read, so the two fit side by side.
        <div className={isAdmin ? "money-stack" : "money-grid"}>
          <section className="card stack">
            <h2>Quotes</h2>
            {isAdmin && isDemo && <p className="demo-note">You're using a demo account, so changes aren't saved.</p>}
            {quotes.data?.length ? (
              <table>
                <thead><tr><th>Quote</th><th>Amount</th><th>Status</th><th>Date</th><th>PDF</th></tr></thead>
                <tbody>
                  {quotes.data.map((q) => (
                    <tr key={q.id}>
                      <td>{documentUrl[q.pdf_path] ? <a href={documentUrl[q.pdf_path]} target="_blank" rel="noreferrer">{q.number}</a> : q.number}</td>
                      <td>{money(q.amount_cents)}</td>
                      <td>{isAdmin ? <StatusPicker jobId={job.id} table="quotes" id={q.id} status={q.status} /> : <span className={`status ${q.status}`}>{STATUS_WORDS[q.status]}</span>}</td>
                      <td>{day(q.issued_on)}</td>
                      <td><PdfLink url={documentUrl[q.pdf_path]} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="muted">No quotes yet.</p>
            )}
            {isAdmin && <DocumentForm jobId={job.id} kind="quote" isDemo={isDemo} />}
          </section>

          <section className="card stack">
            <h2>Invoices</h2>
            {isAdmin && isDemo && <p className="demo-note">You're using a demo account, so changes aren't saved.</p>}
            {invoices.data?.length ? (
              <table>
                <thead><tr><th>Invoice</th><th>Amount</th><th>Status</th><th>Due</th><th>PDF</th></tr></thead>
                <tbody>
                  {invoices.data.map((inv) => (
                    <tr key={inv.id}>
                      <td>
                        {documentUrl[inv.pdf_path] ? <a href={documentUrl[inv.pdf_path]} target="_blank" rel="noreferrer">{inv.number}</a> : inv.number}
                        <span className="muted small sub">{isCredit(inv) ? "Credit" : inv.kind}</span>
                      </td>
                      <td>{money(inv.amount_cents)}</td>
                      <td>
                        {isAdmin ? <StatusPicker jobId={job.id} table="invoices" id={inv.id} status={inv.status} /> : <span className={`status ${inv.status}`}>{isCredit(inv) && inv.status === "paid" ? "Used" : isCredit(inv) && inv.status === "sent" ? "Available" : STATUS_WORDS[inv.status]}</span>}
                        {/* In the status column so it shows on phones too */}
                        {role === "customer" && inv.status === "sent" && !isCredit(inv) && (
                          inv.amount_cents + credit > 0
                            ? <PayButton invoiceId={inv.id} label={credit ? `Pay ${money(inv.amount_cents + credit)}` : "Pay"} />
                            : <span className="muted small sub">Covered by your credit</span>
                        )}
                      </td>
                      <td>{inv.status === "paid" ? `Paid ${day(inv.paid_on)}` : day(inv.due_on)}</td>
                      <td><PdfLink url={documentUrl[inv.pdf_path]} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="muted">No invoices yet.</p>
            )}
            {owed > 0 && <p>Balance due: <b>{money(owed)}</b>{credit < 0 && ` after a ${money(-credit)} credit`}</p>}
            {owed < 0 && <p>{isAdmin ? "You owe this customer" : "JBA owes you"} <b>{money(-owed)}</b>.</p>}
            {isAdmin && <DocumentForm jobId={job.id} kind="invoice" isDemo={isDemo} />}
          </section>
        </div>
      )}
    </main>
    </>
  );
}
