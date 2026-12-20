import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Cadence Academy - independent Trinity-aligned music study",
    template: "%s | Cadence Academy",
  },
  description:
    "An independent, AI-led music academy for Trinity College London graded, theory, certificate and diploma pathways. Not affiliated with Trinity College London.",
  robots: process.env.PREVIEW_MODE === "true" ? { index: false, follow: false } : { index: true, follow: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">
          Skip to main content
        </a>
        {process.env.PREVIEW_MODE === "true" && <div role="status" style={{ background: "#f9e9bf", color: "#352b15", padding: "0.65rem 1rem", textAlign: "center", fontSize: ".9rem" }}>Preview only: accounts and practice history may be deleted after 30 days. Do not enter sensitive information. Certificate uploads and payments are disabled.</div>}
        {children}
      </body>
    </html>
  );
}
