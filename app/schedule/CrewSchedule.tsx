import Link from "next/link";
import LiveRefresh from "@/components/LiveRefresh";
import { day } from "@/lib/format";
import { addDays, blockers, directionsTo, isDone, type ScheduleJob, workDays } from "@/lib/schedule";

const weekdayName = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });

// What crew see: their own upcoming jobs, soonest first. Built for a phone.
export default function CrewSchedule({ jobs, today }: { jobs: ScheduleJob[]; today: string }) {
  const upcoming = jobs
    .filter((job) => job.date && !isDone(job))
    .map((job) => ({ job, days: workDays(job.date!, job.days) }))
    .filter(({ days }) => days[days.length - 1] >= today)
    .sort((a, b) => (a.days[0] < b.days[0] ? -1 : 1));

  return (
    <div className="crew-schedule">
      <LiveRefresh tables={["jobs", "job_readiness"]} />
      <h1>Your schedule</h1>
      {upcoming.length === 0 && <p className="card">No installs coming up. New dates show up here by themselves.</p>}
      {upcoming.map(({ job, days }) => {
        const waiting = blockers(job.readiness);
        const when = days.includes(today) ? "Today" : days[0] === addDays(today, 1) ? "Tomorrow" : weekdayName(days[0]);
        return (
          <article key={job.id} className="card stack">
            <p><b>{when}</b>, {day(days[0])}{days.length > 1 && ` to ${day(days[days.length - 1])}`}</p>
            <h2><Link href={`/jobs/${job.id}`}>{job.title}</Link></h2>
            {waiting.length ? (
              <div className="not-ready"><b>Not ready yet</b><ul>{waiting.map((w) => <li key={w}>{w}</li>)}</ul></div>
            ) : (
              <p className="is-ready"><b>Ready to install</b></p>
            )}
            {job.readiness.note && <p>{job.readiness.note}</p>}
            {job.address && <a className="button light" href={directionsTo(job.address)} target="_blank" rel="noreferrer">Directions to {job.address}</a>}
          </article>
        );
      })}
    </div>
  );
}
