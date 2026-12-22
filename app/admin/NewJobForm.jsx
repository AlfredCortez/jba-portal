"use client";

import { useActionState } from "react";
import { createJob } from "./actions";

const BUILDING_TYPES = ["City apartments", "Warehouse", "Business park", "Other commercial", "Home"];

export default function NewJobForm({ crewOptions }) {
  const [state, action, saving] = useActionState(createJob, null);

  return (
    <form action={action} className="card stack">
      <h2>New job</h2>
      <div className="field-row">
        <div className="stack">
          <label htmlFor="title">Job name</label>
          <input id="title" name="title" required maxLength={200} placeholder="Building 2 entrance canopy" />
        </div>
        <div className="stack">
          <label htmlFor="site_address">Address</label>
          <input id="site_address" name="site_address" maxLength={200} />
        </div>
        <div className="stack">
          <label htmlFor="building_type">Building type</label>
          <select id="building_type" name="building_type">
            {BUILDING_TYPES.map((type) => <option key={type}>{type}</option>)}
          </select>
        </div>
        <div className="stack">
          <label htmlFor="lead_id">Lead</label>
          <select id="lead_id" name="lead_id" defaultValue="">
            <option value="">Pick later</option>
            {crewOptions.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
          </select>
        </div>
      </div>
      {state?.error && <p className="error" role="alert">{state.error}</p>}
      <button className="button" disabled={saving}>{saving ? "Creating" : "Create job"}</button>
      <p className="muted small">New jobs start at "Quote sent." Add customers, crew and the quote on the job's page.</p>
    </form>
  );
}
