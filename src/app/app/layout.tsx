import Link from "next/link";
import { signOutAction } from "@/app/actions/auth";
import { Brand } from "@/components/site-chrome";
import { can } from "@/lib/auth/rbac";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

const STUDY = [
  { href: "/app", label: "Overview" },
  { href: "/app/courses", label: "My courses" },
  { href: "/app/classroom", label: "AI classroom" },
  { href: "/app/practice", label: "Practice studio" },
  { href: "/app/mocks", label: "Mock exams" },
  { href: "/app/library", label: "Resource library" },
];

const ACCOUNT = [
  { href: "/app/progress", label: "Progress" },
  { href: "/app/certificates", label: "Certificates" },
  { href: "/app/subscription", label: "Subscription" },
  { href: "/app/settings", label: "Settings" },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  return (
    <>
      <header className="site-header">
        <div className="shell">
          <Brand />
          <div className="row">
            {can(user.role, "subscriber:read") && (
              <Link href="/admin" className="small" style={{ marginRight: "0.75rem" }}>
                Admin
              </Link>
            )}
            <span className="small muted hide-sm">{user.email}</span>
            <form action={signOutAction}>
              <button className="btn small ghost" type="submit">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      <div className="mobile-nav" aria-label="Section navigation">
        {[...STUDY, ...ACCOUNT].map((item) => (
          <Link key={item.href} href={item.href}>
            {item.label}
          </Link>
        ))}
      </div>

      <div className="app-shell">
        <nav className="side-nav" aria-label="Academy">
          <div className="group">
            <span>Study</span>
            {STUDY.map((item) => (
              <Link key={item.href} href={item.href}>
                {item.label}
              </Link>
            ))}
          </div>
          <div className="group">
            <span>Account</span>
            {ACCOUNT.map((item) => (
              <Link key={item.href} href={item.href}>
                {item.label}
              </Link>
            ))}
          </div>
          <div className="group">
            <span>Session</span>
            <div className="small muted" style={{ padding: "0 0.6rem" }}>
              Signed in as
              <div style={{ color: "var(--ink)" }}>{user.fullName}</div>
            </div>
          </div>
        </nav>
        <main id="main" className="app-main">
          {children}
        </main>
      </div>
    </>
  );
}
