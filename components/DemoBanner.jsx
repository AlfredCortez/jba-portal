import { DEMO_MESSAGE } from "@/lib/viewer-shared";

export default function DemoBanner({ show }) {
  if (!show) return null;
  return <p className="demo-banner">{DEMO_MESSAGE}</p>;
}
