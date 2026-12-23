"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { day } from "@/lib/format";
import {
  blockers, driveBetween, findClashes, forNewDate, isDate, isDone, isReason, type Lift, LIFT_WORDS, type Readiness, type Reason, REASONS, type ScheduleJob,
} from "@/lib/schedule";
import type { PastChange } from "./Schedule";

export type Edit = { date: string | null; days: number; readiness: Readiness; reason: Reason | null };

// One job's date and checklist. The browser's own <dialog> handles the hard
// parts: Escape closes it, and Tab stays inside.
export default function JobDialog({ job, droppedOn, others, history, onSave, onClose }: {
  job: ScheduleJob; droppedOn?: string; others: ScheduleJob[]; history: PastChange[]; onSave: (edit: Edit) => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  const [date, setDate] = useState(droppedOn ?? job.date ?? "");
  const [days, setDays] = useState(String(job.days));
  const [reason, setReason] = useState("");
  const [ready, setReady] = useState(droppedOn && job.date ? forNewDate(job.readiness) : job.readiness);
  const [error, setError] = useState("");

  const done = isDone(job);
  const moving = job.date !== null && date !== job.date;
  const dayCount = Number(days);
  const goodDays = Number.isInteger(dayCount) && dayCount >= 1 && dayCount <= 30;
  const waiting = blockers(ready);
  const usesLift = ready.lift === "needed" || ready.lift === "booked";

  // Check for double-booking as if this were already saved, so you see it first.
  const planned = { ...job, date: isDate(date) ? date : null, days: goodDays ? dayCount : job.days };
  const clashes = done ? [] : findClashes([planned, ...others.filter((other) => other.id !== job.id)]).get(job.id) ?? [];

  const change = (part: Partial<Readiness>) => setReady((now) => ({ ...now, ...part }));

  function pickDate(next: string) {
    // Only the first time it leaves the saved date, so boxes you re-check stay checked.
    if (job.date && date === job.date && next !== job.date) setReady(forNewDate);
    setDate(next);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (date && !isDate(date)) return setError("Pick a real date.");
    if (!goodDays) return setError("Days on site has to be between 1 and 30.");
    if (moving && !isReason(reason)) return setError("Pick why the date is moving.");
    onSave({
      date: date || null,
      days: dayCount,
      reason: moving && isReason(reason) ? reason : null,
      // If no lift is used, there's nothing for it to reach.
      readiness: { ...ready, liftFits: usesLift && ready.liftFits, note: ready.note.trim() },
    });
  }

  return (
    <dialog ref={dialog} className="job-dialog" aria-labelledby="dialog-title" onClose={onClose}>
      <form onSubmit={submit} className="stack">
        <h2 id="dialog-title">{job.title}</h2>
        <p className="muted">{job.address}{job.people.length > 0 && ` · ${job.people.map((p) => p.name).join(", ")}`}</p>

        <div className="field-row">
          <div className="stack">
            <label htmlFor="date">Install date</label>
            <input id="date" type="date" value={date} onChange={(e) => pickDate(e.target.value)} disabled={done} />
          </div>
          <div className="stack">
            <label htmlFor="days">Days on site</label>
            <input id="days" type="number" min={1} max={30} value={days} onChange={(e) => setDays(e.target.value)} disabled={done} />
          </div>
        </div>

        {moving && (
          <div className="stack">
            <label htmlFor="reason">Why is it moving from {day(job.date)}?</label>
            <select id="reason" value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="">Pick a reason</option>
              {Object.entries(REASONS).map(([id, words]) => <option key={id} value={id}>{words}</option>)}
            </select>
            <p className="muted small">The lift booking and clear site were for the old day, so confirm them again below.</p>
          </div>
        )}

        {clashes.length > 0 && (
          <div className="clash-note" role="status">
            {clashes.map(({ person, day: on, other }) => (
              <p key={`${person}-${on}-${other.id}`}>
                <b>{person}</b> is also on {other.title} on {day(on)}.{" "}
                {job.address && other.address && <a href={driveBetween(job.address, other.address)} target="_blank" rel="noreferrer">Check the drive</a>}
              </p>
            ))}
          </div>
        )}

        {!done && (
          <fieldset className="stack">
            <legend>Ready to install?</legend>
            <label className="check"><input type="checkbox" checked={ready.material} onChange={(e) => change({ material: e.target.checked })} /> All material is here</label>
            <div className="stack">
              <label htmlFor="lift">Lift or equipment</label>
              <select id="lift" value={ready.lift} onChange={(e) => change({ lift: e.target.value as Lift })}>
                {Object.entries(LIFT_WORDS).map(([id, words]) => <option key={id} value={id}>{words}</option>)}
              </select>
            </div>
            {usesLift && (
              <label className="check"><input type="checkbox" checked={ready.liftFits} onChange={(e) => change({ liftFits: e.target.checked })} /> The lift can get to the spot</label>
            )}
            <label className="check"><input type="checkbox" checked={ready.siteClear} onChange={(e) => change({ siteClear: e.target.checked })} /> The site is clear that day</label>
            <div className="stack">
              <label htmlFor="note">Note for the crew (customers don&apos;t see this)</label>
              <textarea id="note" rows={2} maxLength={500} value={ready.note} onChange={(e) => change({ note: e.target.value })} />
            </div>
            <p className={waiting.length ? "not-ready" : "is-ready"} role="status"><b>{waiting.length ? waiting.join(", ") : "Ready to install"}</b></p>
          </fieldset>
        )}

        {history.length > 0 && (
          <div className="stack">
            <h3>Date changes</h3>
            <ul className="date-history">
              {history.map((h) => <li key={h.id}>{day(h.from)} to {h.to ? day(h.to) : "no date"}: {REASONS[h.reason]}</li>)}
            </ul>
          </div>
        )}

        {error && <p className="error" role="alert">{error}</p>}
        <div className="button-row">
          {!done && <button className="button">Save</button>}
          <button type="button" className="button light" onClick={onClose}>{done ? "Close" : "Cancel"}</button>
          <Link href={`/jobs/${job.id}`}>Open job page</Link>
        </div>
      </form>
    </dialog>
  );
}
