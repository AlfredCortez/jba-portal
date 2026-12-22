import "@fontsource/archivo/600.css";
import "@fontsource/archivo/700.css";
import "@fontsource/public-sans/400.css";
import "@fontsource/public-sans/600.css";
import "./globals.css";
import SiteFooter from "@/components/SiteFooter";

export const metadata = { title: { default: "JBA Ventures job portal", template: "%s | JBA Ventures" } };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
