import { OFFICE_PHONE, WEBSITE_URL } from "@/lib/site";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <p><b>JBA Ventures</b> · Shade solutions · Licensed and insured</p>
      <p>
        Questions? Call <a href={OFFICE_PHONE.link}>{OFFICE_PHONE.text}</a> · <a href={WEBSITE_URL}>jbaventures.app</a>
      </p>
      <p className="portfolio-note">A portfolio project by Alfred Cortez, not a real business. All jobs and customers are made up.</p>
    </footer>
  );
}
