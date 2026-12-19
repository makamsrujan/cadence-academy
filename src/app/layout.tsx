import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Cadence Academy - independent Trinity-aligned music study",
    template: "%s | Cadence Academy",
  },
  description:
    "An independent, AI-led music academy for Trinity College London graded, theory, certificate and diploma pathways. Not affiliated with Trinity College London.",
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
