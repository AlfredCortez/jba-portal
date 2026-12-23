"use client";

import { type ReactNode, startTransition, useMemo, useOptimistic, useState } from "react";
import {
  DndContext, type DragEndEvent, DragOverlay, MouseSensor, pointerWithin, TouchSensor, useDraggable, useDroppable, useSensor, useSensors,
} from "@dnd-kit/core";
import { useRouter } from "next/navigation";
import { useLiveJobs } from "@/components/useLiveJobs";
import { day } from "@/lib/format";
import {
  addDays, blockers, countReasons, findClashes, isDone, isWeekend, mondayOf, needsDate, REASONS, type Reason, type ScheduleJob, workDays,
} from "@/lib/schedule";
import { stageColor, stageIndex } from "@/lib/stages";
import { saveDate, saveReadiness, type SaveResult } from "./actions";
import JobDialog, { type Edit } from "./JobDialog";

export type PastChange = { id: number; jobId: string; from: string; to: string | null; reason: Reason };
type Patch = Partial<Pick<ScheduleJob, "date" | "days" | "readiness">>;
type Notice = { text: string; error?: boolean };

const LIVE_WORDS = { connecting: "Connecting", live: "Live", offline: "Reconnecting" };
const LIVE_TABLES = ["jobs", "job_readiness"];
const quiet = { onDragStart: () => undefined, onDragOver: () => undefined, onDragEnd: () => undefined, onDragCancel: () => undefined };
const dayName = (date: string, options: Intl.DateTimeFormatOptions) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
const applyPatch = (jobs: ScheduleJob[], id: string, patch: Patch) => jobs.map((job) => (job.id === id ? { ...job, ...patch } : job));

export default function Schedule({ jobs, changes, today, isDemo, banner }: {
  jobs: ScheduleJob[]; changes: PastChange[]; today: string; isDemo: boolean; banner: ReactNode;
}) {
  const router = useRouter();
  const live = useLiveJobs(undefined, LIVE_TABLES);

  // Demo visitors can change things for real, but only on their own screen.
  const [demoPatches, setDemoPatches] = useState<Record<string, Patch>>({});
  const [demoChanges, setDemoChanges] = useState<PastChange[]>([]);
  const saved = useMemo(() => Object.entries(demoPatches).reduce((list, [id, patch]) => applyPatch(list, id, patch), jobs), [jobs, demoPatches]);
  const [shown, showPatch] = useOptimistic(saved, (list, { id, patch }: { id: string; patch: Patch }) => applyPatch(list, id, patch));
  const history = useMemo(() => [...demoChanges, ...changes], [demoChanges, changes]);

  const [firstDay, setFirstDay] = useState(mondayOf(today));
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  // Which job's window is open, and the day it was dropped on if it was dragged.
  const [open, setOpen] = useState<{ id: string; droppedOn?: string } | null>(null);

  const visibleDays = Array.from({ length: 14 }, (_, i) => addDays(firstDay, i));
  const clashes = useMemo(() => findClashes(shown), [shown]);
  const waiting = shown.filter(needsDate);
  const byDay = useMemo(() => {
    const map = new Map<string, ScheduleJob[]>();
    for (const job of shown) {
      if (!job.date) continue;
      for (const date of workDays(job.date, job.days)) map.set(date, [...(map.get(date) ?? []), job]);
    }
    return map;
  }, [shown]);

  const openJob = open && shown.find((job) => job.id === open.id);
  const dragging = shown.find((job) => job.id === draggingId);
  const reasons = countReasons(history);

  function save(job: ScheduleJob, edit: Edit) {
    const dateChanged = edit.date !== job.date || edit.days !== job.days;
    const readinessChanged = JSON.stringify(edit.readiness) !== JSON.stringify(job.readiness);
    setOpen(null);
    if (!dateChanged && !readinessChanged) return;

    const patch: Patch = { date: edit.date, days: edit.days, readiness: edit.readiness };
    const text = edit.date === job.date ? `${job.title} updated.` : edit.date ? `${job.title} is set for ${day(edit.date)}.` : `${job.title} needs a new date.`;

    if (isDemo) {
      setDemoPatches((all) => ({ ...all, [job.id]: patch }));
      if (job.date && edit.date !== job.date && edit.reason) {
        const change = { id: -Date.now(), jobId: job.id, from: job.date, to: edit.date, reason: edit.reason };
        setDemoChanges((all) => [change, ...all]);
      }
      setNotice({ text: `${text} Demo changes aren't saved.` });
      return;
    }

    startTransition(async () => {
      showPatch({ id: job.id, patch });
      setNotice(null);
      let result: SaveResult = { ok: true };
      try {
        if (dateChanged) result = await saveDate(job.id, { from: job.date, to: edit.date, days: edit.days, reason: edit.reason });
        if (result.ok && readinessChanged) result = await saveReadiness(job.id, edit.readiness);
      } catch {
        result = { ok: false, error: "That couldn't be saved. Check your connection and try again." };
      }
      setNotice(result.ok ? { text } : { text: result.error, error: true });
      if (!result.ok) router.refresh();
    });
  }

  function endDrag({ active, over }: DragEndEvent) {
    setDraggingId(null);
    const job = shown.find((j) => j.id === String(active.data.current?.jobId));
    if (!job || !over) return;
    const date = String(over.id);
    if (date === job.date) return;
    // A first date saves right away. Moving one asks why, so it opens the window.
    if (job.date) setOpen({ id: job.id, droppedOn: date });
    else save(job, { date, days: job.days, readiness: job.readiness, reason: null });
  }

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );

  return (
    <>
      <header className="board-head">
        <h1>Schedule</h1>
        <p className={`live ${live}`} role="status">{LIVE_WORDS[live]}</p>
        <p className="muted">Drag a job to a day, or select it to set the date and checklist.</p>
      </header>
      {banner}

      <DndContext
        id="schedule"
        sensors={sensors}
        autoScroll={{ threshold: { x: 0.08, y: 0.08 } }} // only scroll when very near the edge
        collisionDetection={pointerWithin}
        accessibility={{ announcements: quiet, screenReaderInstructions: { draggable: "" } }}
        onDragStart={({ active }) => setDraggingId(String(active.data.current?.jobId))}
        onDragEnd={endDrag}
        onDragCancel={() => setDraggingId(null)}
      >
        <section className="needs-date" aria-labelledby="needs-date">
          <h2 id="needs-date">Needs a date <span className="count">{waiting.length}</span></h2>
          {waiting.length === 0 ? (
            <p className="muted">Every approved job has a date.</p>
          ) : (
            <div>
              {waiting.map((job) => <Chip key={job.id} dragId={job.id} job={job} clash={false} onOpen={() => setOpen({ id: job.id })} />)}
            </div>
          )}
        </section>

        <div className="calendar-panel">
        <div className="week-bar">
          <h2>{dayName(firstDay, { month: "long", day: "numeric" })} to {dayName(visibleDays[13], { month: "long", day: "numeric", year: "numeric" })}</h2>
          <button type="button" className="button light small-button" onClick={() => setFirstDay(addDays(firstDay, -7))}>Earlier</button>
          <button type="button" className="button light small-button" onClick={() => setFirstDay(mondayOf(today))}>This week</button>
          <button type="button" className="button light small-button" onClick={() => setFirstDay(addDays(firstDay, 7))}>Later</button>
        </div>

        <div className="calendar">
          {visibleDays.map((date) => (
            <DayCell key={date} date={date} today={today}>
              {(byDay.get(date) ?? []).map((job) => (
                <Chip
                  key={job.id}
                  dragId={`${job.id}|${date}`}
                  job={job}
                  clash={!!clashes.get(job.id)?.some((c) => c.day === date)}
                  onOpen={() => setOpen({ id: job.id })}
                />
              ))}
            </DayCell>
          ))}
        </div>
        </div>
        <DragOverlay dropAnimation={null}>{dragging && <div className="chip lifted"><b>{dragging.title}</b></div>}</DragOverlay>
      </DndContext>

      <section className="card stack delays">
        <h2>What moves our install dates</h2>
        {reasons.length === 0 ? (
          <p className="muted">When a date moves, the reason you pick is counted here.</p>
        ) : (
          <>
          <p className="top-delay">
            <b>{REASONS[reasons[0].reason]}</b> {reasons[1]?.count === reasons[0].count ? "is tied for the most common reason" : "is the most common reason"}: {reasons[0].count} of {history.length} {history.length === 1 ? "move" : "moves"}.
          </p>
          <ul>
            {reasons.map(({ reason, count }) => (
              <li key={reason} className={count === reasons[0].count ? "most" : ""}>
                <span>{REASONS[reason]}</span>
                <span className="track" aria-hidden="true"><i style={{ width: `${(count / reasons[0].count) * 100}%` }} /></span>
                <b>{count}</b>
              </li>
            ))}
          </ul>
          </>
        )}
      </section>

      {openJob && open && (
        <JobDialog
          key={`${open.id}-${open.droppedOn ?? ""}`}
          job={openJob}
          droppedOn={open.droppedOn}
          others={shown}
          history={history.filter((change) => change.jobId === open.id)}
          onSave={(edit) => save(openJob, edit)}
          onClose={() => setOpen(null)}
        />
      )}

      <div className="board-notice" role={notice?.error ? "alert" : "status"}>
        {notice && (
          <div className={notice.error ? "is-error" : ""}>
            <p>{notice.text}</p>
            <button type="button" onClick={() => setNotice(null)}>Dismiss</button>
          </div>
        )}
      </div>
    </>
  );
}

function DayCell({ date, today, children }: { date: string; today: string; children: ReactNode }) {
  const isToday = date === today;
  const { setNodeRef, isOver } = useDroppable({ id: date });
  return (
    <section ref={setNodeRef} className={`day${isWeekend(date) ? " weekend" : ""}${isToday ? " today" : ""}${date < today ? " past" : ""}${isOver ? " over" : ""}`}>
      <h3><span>{dayName(date, { weekday: "short" })}</span> {dayName(date, { month: "short", day: "numeric" })}{isToday && <em>Today</em>}</h3>
      {children}
    </section>
  );
}

function Chip({ job, dragId, clash, onOpen }: { job: ScheduleJob; dragId: string; clash: boolean; onOpen: () => void }) {
  const done = isDone(job);
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: dragId, data: { jobId: job.id }, disabled: done });
  const waiting = done ? [] : blockers(job.readiness);

  return (
    <button
      type="button"
      ref={setNodeRef}
      {...listeners}
      onClick={onOpen}
      className={`chip${isDragging ? " ghost" : ""}${done ? " done" : ""}`}
      style={{ borderTopColor: stageColor(stageIndex(job.stage)) }}
    >
      <b>{job.title}</b>
      {done ? <span>Installed</span> : waiting.length ? (
        <span className="chip-wait">{waiting[0]}{waiting.length > 1 && `, +${waiting.length - 1} more`}</span>
      ) : <span className="chip-ready">Ready</span>}
      {clash && <span className="chip-clash">Crew double-booked</span>}
    </button>
  );
}
