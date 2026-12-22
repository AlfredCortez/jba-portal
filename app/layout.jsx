import "./globals.css";

export const metadata = { title: { default: "JBA Ventures job portal", template: "%s | JBA Ventures" } };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
