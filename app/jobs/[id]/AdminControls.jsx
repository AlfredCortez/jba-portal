"use client";

import { useActionState } from "react";
import { stages } from "@/lib/stages";
import { updateJob } from "./actions";

export default function AdminControls({ job, crewOptions }) {
  const [state, action, saving] = useActionState(updateJob, null);

  return (
    <form action={action} className="card stack admin-controls">
      <h2>Admin</h2>
      <input type="hidden" name="id" value={job.id} />
      <div className="field-row">
        <div className="stack">
          <label htmlFor="lead_id">Lead on this job</label>
          {/* "key" rebuilds the menu when a live update changes the job, so saving can't undo it */}
          <select key={job.lead_id} id="lead_id" name="lead_id" defaultValue={job.lead_id ?? ""}>
            <option value="">No lead yet</option>
            {crewOptions.map((person) => (
              <option key={person.id} value={person.id}>{person.full_name}</option>
            ))}
          </select>
        </div>
        <div className="stack">
          <label htmlFor="stage">Step</label>
          <select key={job.stage} id="stage" name="stage" defaultValue={job.stage}>
            {stages.map((stage, i) => (
              <option key={stage.id} value={stage.id}>{i + 1}. {stage.label}</option>
            ))}
          </select>
        </div>
      </div>
      {state?.error && <p className="error" role="alert">{state.error}</p>}
      {state?.saved && <p className="notice" role="status">Saved.</p>}
      <button className="button" disabled={saving}>{saving ? "Saving" : "Save changes"}</button>
    </form>
  );
}
