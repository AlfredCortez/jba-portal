import { stageColor, stageIndex, stages } from "@/lib/stages";

const formatDate = (date) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

// One colored bar per step. Finished steps take their color; later steps stay grey.
// The current step is also written out, so nobody has to rely on color alone.
export default function StageTracker({ stage, dates = [] }) {
  const current = stageIndex(stage);
  const reachedOn = Object.fromEntries(dates.map((d) => [d.stage, d.reached_on]));

  return (
    <div className="tracker">
      <p className="tracker-current">
        <span className="tracker-dot" style={{ background: stageColor(current) }} />
        Step {current + 1} of {stages.length}: <b>{stages[current]?.label}</b>
      </p>
      <ol className="tracker-steps" aria-label="Progress">
        {stages.map((step, i) => {
          const done = i <= current;
          return (
            <li key={step.id} className={done ? "done" : ""}>
              <span className="tracker-bar" style={done ? { background: stageColor(i) } : undefined} />
              <span className="tracker-label">{step.label}</span>
              <span className="tracker-date">{reachedOn[step.id] ? formatDate(reachedOn[step.id]) : ""}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
