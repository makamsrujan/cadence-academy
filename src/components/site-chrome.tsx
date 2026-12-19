import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { getCurrentUser } from "@/server/session";

export function Brand() {
  return (
    <Link href="/" className="brand" aria-label={`${BRAND.name} home`}>
      <span className="brand-mark" aria-hidden="true">
        {BRAND.mark}
      </span>
      <span>
        {BRAND.shortName}
        <span style={{ color: "var(--brass)" }}>.</span>
      </span>
    </Link>
  );
}

export async function SiteHeader() {
  const user = await getCurrentUser();
  return (
    <header className="site-header">
      <div className="shell">
        <Brand />
        <nav className="nav" aria-label="Main">
          <Link href="/qualifications">Qualifications</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/about" className="hide-sm">
            About
          </Link>
          <Link href="/help" className="hide-sm">
            Help
          </Link>
          {user ? (
            <Link href="/app" className="btn small">
              My academy
            </Link>
          ) : (
            <>
              <Link href="/signin" className="hide-sm">
                Sign in
              </Link>
              <Link href="/register" className="btn small">
                Start learning
              </Link>
            </>
          )}
          <details className="nav-menu">
            <summary aria-label="Open navigation menu">Menu</summary>
            <div className="nav-menu-panel">
              <Link href="/qualifications">Qualifications</Link>
              <Link href="/pricing">Pricing</Link>
              <Link href="/about">About</Link>
              <Link href="/help">Help and support</Link>
              {user ? (
                <Link href="/app">My academy</Link>
              ) : (
                <>
                  <Link href="/signin">Sign in</Link>
                  <Link href="/register">Start learning</Link>
                </>
              )}
            </div>
          </details>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="footer">
      <div className="shell">
        <div className="cols">
          <div>
            <Brand />
            <p style={{ marginTop: "0.9rem", maxWidth: "38ch" }}>
              An independent music education platform. {BRAND.name} is not affiliated with, endorsed
              by, or an examination centre of Trinity College London.
            </p>
            <p className="small">
              Mock examinations on this platform are unofficial practice tools. They are not
              Trinity examinations and do not produce Trinity results.
            </p>
          </div>
          <div>
            <div className="eyebrow" style={{ marginBottom: "0.6rem" }}>
              Study
            </div>
            <p className="small">
              <Link href="/qualifications">Qualification catalogue</Link>
            </p>
            <p className="small">
              <Link href="/pricing">Plans</Link>
            </p>
            <p className="small">
              <Link href="/app/practice">Practice studio</Link>
            </p>
          </div>
          <div>
            <div className="eyebrow" style={{ marginBottom: "0.6rem" }}>
              Platform
            </div>
            <p className="small">
              <Link href="/about">About and content policy</Link>
            </p>
            <p className="small">
              <Link href="/help">Help</Link>
            </p>
            <p className="small">
              <Link href="/legal/terms">Terms and privacy</Link>
            </p>
          </div>
        </div>
        <div className="hairline" style={{ margin: "2rem 0 1rem" }} />
        <p className="small" style={{ margin: 0 }}>
          Syllabus references link to official Trinity College London documents. Always confirm
          requirements against the current official syllabus before entering an exam.
        </p>
      </div>
    </footer>
  );
}
