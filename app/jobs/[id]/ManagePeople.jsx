"use client";

import { useActionState } from "react";
import { addPerson, removePerson } from "./actions";

// Admin box for adding and removing customers and crew on one job.
export default function ManagePeople({ jobId, kind, onJob, everyone }) {
  const [state, action, saving] = useActionState(addPerson, null);
  const isCrew = kind === "crew";
  const available = everyone.filter((p) => !onJob.some((o) => o.id === p.id));

  return (
    <section className="card stack">
      <h2>{isCrew ? "Crew on this job" : "Customers on this job"}</h2>
      {onJob.length ? (
        <ul className="people">
          {onJob.map((person) => (
            <li key={person.id} className="person-line">
              <span>
                <b>{person.full_name}</b>
                {person.note && <span className="muted"> · {person.note}</span>}
                {person.phone && <a href={`tel:${person.phone}`}>{person.phone}</a>}
              </span>
              <form action={removePerson}>
                <input type="hidden" name="job_id" value={jobId} />
                <input type="hidden" name="person_id" value={person.id} />
                <input type="hidden" name="kind" value={kind} />
                <button className="link-button">Remove</button>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">{isCrew ? "No crew yet. The lead is set in the Admin box." : "No customers yet."}</p>
      )}

      {available.length > 0 && (
        <form action={action} className="stack add-person">
          <input type="hidden" name="job_id" value={jobId} />
          <input type="hidden" name="kind" value={kind} />
          <label htmlFor={`${kind}-person`}>Add {isCrew ? "crew" : "a customer"}</label>
          <select id={`${kind}-person`} name="person_id" required defaultValue="">
            <option value="" disabled>Choose…</option>
            {available.map((p) => <option key={p.id} value={p.id}>{p.full_name}{p.company ? ` (${p.company})` : ""}</option>)}
          </select>
          {isCrew ? (
            <label className="check"><input type="checkbox" name="show_to_customer" /> Show their phone to the customer</label>
          ) : (
            <>
              <label htmlFor="contact-title">Their role on the job (optional)</label>
              <input id="contact-title" name="title" maxLength={80} placeholder="Property manager" />
            </>
          )}
          {state?.error && <p className="error" role="alert">{state.error}</p>}
          <button className="button light" disabled={saving}>{saving ? "Adding" : "Add"}</button>
        </form>
      )}
    </section>
  );
}
