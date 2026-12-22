import Link from "next/link";
import { notFound } from "next/navigation";
import DemoBanner from "@/components/DemoBanner";
import SiteHeader from "@/components/SiteHeader";
import { getViewer } from "@/lib/viewer";
import NewJobForm from "./NewJobForm";
import PersonRow from "./PersonRow";

export const metadata = { title: "Admin" };

const GROUPS = [
  ["admin", "Admins"],
  ["employee", "Employees"],
  ["customer", "Customers"],
];

export default async function AdminPage() {
  const viewer = await getViewer();
  // Non-admins get the same page as a missing page.
  if (viewer.role !== "admin") notFound();

  const { data: people } = await viewer.supabase.from("profiles").select("id, full_name, phone, company, role").order("full_name");
  const crewOptions = (people ?? []).filter((p) => p.role !== "customer");

  return (
    <>
    <SiteHeader viewer={viewer} />
    <main className="jobs">
      <Link href="/jobs" className="back">← All jobs</Link>
      <h1>Admin</h1>
      <DemoBanner show={viewer.isDemo} />

      <NewJobForm crewOptions={crewOptions} />

      <section className="card stack">
        <h2>People</h2>
        <p className="muted">
          Change names, phone numbers and roles here. Everyone starts as a customer. Promote crew to Employee.
        </p>
        {GROUPS.map(([role, heading]) => {
          const group = (people ?? []).filter((p) => p.role === role);
          return (
            <div key={role} className="stack">
              <h3>{heading} ({group.length})</h3>
              <ul className="person-list">
                {group.map((person) => <PersonRow key={person.id} person={person} isMe={person.id === viewer.id} />)}
              </ul>
            </div>
          );
        })}
      </section>

      <section className="card stack">
        <h2>Adding a new login</h2>
        <p>For now, new logins are added in Supabase. That keeps the key that can create accounts out of this website.</p>
        <ol className="steps-list">
          <li>In Supabase, go to <b>Authentication</b>, then <b>Users</b>, then <b>Add user</b>, then <b>Send invitation</b>.</li>
          <li>Enter their email. They'll appear on this page as a customer.</li>
          <li>Fill in their name and phone here, and change the role if they're crew.</li>
          <li>Add them to a job from that job's page.</li>
        </ol>
      </section>
    </main>
    </>
  );
}
