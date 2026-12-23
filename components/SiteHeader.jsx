import Link from "next/link";
import { signOut } from "@/app/actions";
import Logo from "./Logo";

const ROLE_NAMES = { admin: "Admin", employee: "Crew", customer: "Customer" };

// The navy bar across the top of every logged-in page.
export default function SiteHeader({ viewer }) {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link href="/jobs" className="brand" aria-label="JBA Ventures, all jobs">
          <Logo light />
          <span>
            JBA Ventures
            <small>Job portal</small>
          </span>
        </Link>
        <div className="header-right">
          <span className="who">{viewer.name}<small>{ROLE_NAMES[viewer.role]}</small></span>
          {viewer.role === "admin" && <Link className="header-button" href="/board">Board</Link>}
          {viewer.role !== "customer" && <Link className="header-button" href="/schedule">Schedule</Link>}
          {viewer.role === "admin" && <Link className="header-button" href="/admin">Admin</Link>}
          <form action={signOut}><button className="header-button">Log out</button></form>
        </div>
      </div>
    </header>
  );
}
