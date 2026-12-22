import Link from "next/link";

// Shown for a job that doesn't exist, or one this person isn't allowed to see.
// Both look the same on purpose, so nobody can tell which jobs exist.
export default function JobNotFound() {
  return (
    <main className="jobs">
      <div className="card stack">
        <h1>Job not found</h1>
        <p>This job doesn't exist, or you don't have access to it.</p>
        <Link className="button light" href="/jobs">Back to your jobs</Link>
      </div>
    </main>
  );
}
