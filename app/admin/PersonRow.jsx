"use client";

import { useActionState } from "react";
import { updatePerson } from "./actions";

export default function PersonRow({ person, isMe }) {
  const [state, action, saving] = useActionState(updatePerson, null);

  return (
    <li>
      <form action={action} className="person-form">
        <input type="hidden" name="id" value={person.id} />
        <input type="hidden" name="current_role" value={person.role} />
        <input name="full_name" aria-label="Name" defaultValue={person.full_name ?? ""} placeholder="Name" />
        <input name="phone" aria-label="Phone" defaultValue={person.phone ?? ""} placeholder="Phone" />
        <input name="company" aria-label="Company" defaultValue={person.company ?? ""} placeholder="Company" />
        <select name="role" aria-label="Role" defaultValue={person.role} disabled={isMe}>
          <option value="customer">Customer</option>
          <option value="employee">Employee</option>
          <option value="admin">Admin</option>
        </select>
        {/* A disabled field isn't sent, so send the current role instead */}
        {isMe && <input type="hidden" name="role" value={person.role} />}
        <button className="button light" disabled={saving}>{saving ? "Saving" : "Save"}</button>
      </form>
      {state?.error && <p className="error small" role="alert">{state.error}</p>}
      {state?.saved && <p className="saved small" role="status">Saved.</p>}
    </li>
  );
}
