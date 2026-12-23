import { type SyntheticEvent } from "react";
import Link from "next/link";
import { useDraggable } from "@dnd-kit/core";
import type { BoardJob } from "@/lib/board";
import { day, money } from "@/lib/format";
import { stages } from "@/lib/stages";

// The details on a card. Also used for the copy that follows your cursor.
export function CardFace({ job }: { job: BoardJob }) {
  return (
    <>
      {/* draggable={false} stops the browser from dragging the link instead of the card */}
      <h3><Link href={`/jobs/${job.id}`} draggable={false}>{job.title}</Link></h3>
      {job.address && <p className="muted small">{job.address}</p>}
      <p className="small">{job.lead ?? "No lead yet"}{job.scheduledFor && `, install ${day(job.scheduledFor)}`}</p>
      {job.dueCents > 0 && <span className="due-tag">{money(job.dueCents)} due</span>}
      {job.dueCents < 0 && <span className="due-tag">We owe {money(-job.dueCents)}</span>}
    </>
  );
}

const keepFromDragging = (event: SyntheticEvent) => event.stopPropagation();

export function JobCard({ job, flash, onMove }: { job: BoardJob; flash: boolean; onMove: (to: string) => void }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: job.id });

  return (
    <article ref={setNodeRef} {...listeners} className={`board-card${isDragging ? " ghost" : ""}${flash ? " flash" : ""}`}>
      <CardFace job={job} />
      <select
        id={`move-${job.id}`}
        aria-label={`Move ${job.title} to`}
        value={job.stage}
        onChange={(event) => onMove(event.target.value)}
        onMouseDown={keepFromDragging}
        onTouchStart={keepFromDragging}
      >
        {stages.map((stage) => <option key={stage.id} value={stage.id}>{stage.label}</option>)}
      </select>
    </article>
  );
}
