"use client";

import { type ReactNode, startTransition, useEffect, useMemo, useOptimistic, useRef, useState } from "react";
import {
  DndContext, type DragEndEvent, DragOverlay, MouseSensor, pointerWithin, TouchSensor, useDroppable, useSensor, useSensors,
} from "@dnd-kit/core";
import { useRouter } from "next/navigation";
import { useLiveJobs } from "@/components/useLiveJobs";
import { type BoardJob, buildColumns, type Column, describeMove, stageLabel, whyNot, withMove } from "@/lib/board";
import { moveJob } from "./actions";
import { CardFace, JobCard } from "./JobCard";

type Notice = { text: string; error?: boolean; undo?: { id: string; to: string } };

const LIVE_WORDS = { connecting: "Connecting", live: "Live", offline: "Reconnecting" };

// Drag messages for screen readers are turned off because the board has its own
// (the notice below), and every card has a "Move to" menu that works without dragging.
const quiet = { onDragStart: () => undefined, onDragOver: () => undefined, onDragEnd: () => undefined, onDragCancel: () => undefined };

export default function Board({ jobs, isDemo, banner }: { jobs: BoardJob[]; isDemo: boolean; banner: ReactNode }) {
  const router = useRouter();

  // Demo visitors can drag for real, but only on their own screen.
  const [demoMoves, setDemoMoves] = useState<Record<string, string>>({});
  const saved = useMemo(
    () => Object.entries(demoMoves).reduce((list, [id, stage]) => withMove(list, id, stage), jobs),
    [jobs, demoMoves],
  );

  // Show a move right away, before the server answers. If the server says no,
  // React puts the card back on its own.
  const [shown, showMove] = useOptimistic(saved, (list, move: { id: string; to: string }) => withMove(list, move.id, move.to));
  const columns = buildColumns(shown);

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  const dragging = shown.find((job) => job.id === draggingId);

  // ---------- Live updates from other people ----------
  const myMoves = useRef(new Set<string>());
  const live = useLiveJobs((change) => {
    if (!change.id || !change.stage) return;
    // Hearing about our own move? Nothing to announce.
    if (myMoves.current.delete(`${change.id}:${change.stage}`)) return;
    const before = shown.find((job) => job.id === change.id);
    if (!before || before.stage === change.stage) return;
    setNotice({ text: `Live update: ${before.title} is now at ${stageLabel(change.stage)}.` });
    setFlashId(change.id);
  });
  useEffect(() => {
    if (!flashId) return;
    const timer = setTimeout(() => setFlashId(null), 2500);
    return () => clearTimeout(timer);
  }, [flashId, notice]);

  // ---------- Moving a job ----------
  const focusAfterMove = useRef<string | null>(null);
  useEffect(() => {
    // The card is rebuilt in its new column, so put keyboard focus back on it.
    if (!focusAfterMove.current) return;
    document.getElementById(`move-${focusAfterMove.current}`)?.focus();
    focusAfterMove.current = null;
  });

  function move(id: string, to: string, isUndo = false) {
    const job = shown.find((j) => j.id === id);
    if (!job || job.stage === to) return;
    const problem = whyNot(job, to);
    if (problem) return setNotice({ text: problem, error: true });
    const from = job.stage;
    const undo = isUndo ? undefined : { id, to: from };

    if (isDemo) {
      setDemoMoves((moves) => ({ ...moves, [id]: to }));
      setNotice({ text: `${describeMove(job, to)} Demo moves aren't saved.`, undo });
      return;
    }

    startTransition(async () => {
      showMove({ id, to });
      myMoves.current.add(`${id}:${to}`);
      setNotice(null);
      try {
        const result = await moveJob(id, from, to);
        if (result.ok) {
          setNotice({ text: describeMove(job, to), undo });
        } else {
          myMoves.current.delete(`${id}:${to}`);
          setNotice({ text: result.error, error: true });
          router.refresh();
        }
      } catch {
        myMoves.current.delete(`${id}:${to}`);
        setNotice({ text: "That move couldn't be saved. Check your connection and try again.", error: true });
      }
    });
  }

  // A mouse must travel a little, and a finger must hold still a moment, before a
  // drag starts. That keeps clicking a link and scrolling on a phone working.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );

  function endDrag({ active, over }: DragEndEvent) {
    setDraggingId(null);
    if (over) move(String(active.id), String(over.id));
  }

  return (
    <>
      <header className="board-head">
        <h1>Job board</h1>
        <p className={`live ${live}`} role="status">{LIVE_WORDS[live]}</p>
        <p className="muted">Drag a job to its next step, or use its menu.</p>
      </header>
      {banner}

      <DndContext
        id="job-board"
        sensors={sensors}
        collisionDetection={pointerWithin}
        accessibility={{ announcements: quiet, screenReaderInstructions: { draggable: "" } }}
        onDragStart={({ active }) => setDraggingId(String(active.id))}
        onDragEnd={endDrag}
        onDragCancel={() => setDraggingId(null)}
      >
        <div className="board" role="region" aria-label="Jobs by step" tabIndex={0}>
          {columns.map((column) => (
            <StepColumn key={column.id} column={column}>
              {column.jobs.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  flash={job.id === flashId}
                  onMove={(to) => {
                    focusAfterMove.current = job.id;
                    move(job.id, to);
                  }}
                />
              ))}
            </StepColumn>
          ))}
        </div>
        <DragOverlay dropAnimation={null}>
          {dragging && <div className="board-card lifted"><CardFace job={dragging} /></div>}
        </DragOverlay>
      </DndContext>

      <div className="board-notice" role={notice?.error ? "alert" : "status"}>
        {notice && (
          <div className={notice.error ? "is-error" : ""}>
            <p>{notice.text}</p>
            {notice.undo && <button type="button" onClick={() => move(notice.undo!.id, notice.undo!.to, true)}>Undo</button>}
            <button type="button" onClick={() => setNotice(null)}>Dismiss</button>
          </div>
        )}
      </div>
    </>
  );
}

function StepColumn({ column, children }: { column: Column; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  return (
    <section ref={setNodeRef} className={`board-column${isOver ? " over" : ""}`} style={{ borderTopColor: column.color }} aria-labelledby={`step-${column.id}`}>
      <h2 id={`step-${column.id}`}>{column.label} <span>{column.jobs.length}</span></h2>
      {column.jobs.length === 0 && <p className="muted small">No jobs here</p>}
      {children}
    </section>
  );
}
