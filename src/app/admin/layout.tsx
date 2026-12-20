import Link from "next/link";
import { redirect } from "next/navigation";
import { signOutAction } from "@/app/actions/auth";
import { Brand } from "@/components/site-chrome";
import { can, isStaff } from "@/lib/auth/rbac";
import { requireUser } from "@/server/session";
import { isFounder } from "@/lib/billing/founder";

export const dynamic = "force-dynamic";

const GROUPS = [
  {
    label: "Curriculum",
    links: [
      { href: "/admin", label: "Overview" },
      { href: "/admin/catalogue", label: "Catalogue" },
      { href: "/admin/syllabus", label: "Syllabus sources" },
      { href: "/admin/repertoire", label: "Repertoire" },
      { href: "/admin/courses", label: "Courses & coverage" },
      { href: "/admin/coverage", label: "Production coverage" },
    ],
  },
  {
    label: "Learners",
    links: [
      { href: "/admin/certificates", label: "Certificate review" },
      { href: "/admin/subscribers", label: "Subscribers" },
    ],
  },
  {
    label: "Operations",
    links: [
      { href: "/admin/plans", label: "Plans & flags" },
      { href: "/admin/operations", label: "Founder command centre" },
      { href: "/admin/business", label: "Business report" },
      { href: "/admin/resources", label: "Licences & resources" },
      { href: "/admin/agents", label: "Business agents" },
      { href: "/admin/system", label: "System health" },
    ],
  },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("/admin");
  if (!isStaff(user.role)) redirect("/app?error=forbidden");
  const canSeeLink = (href: string) =>
    (href !== "/admin/plans" || can(user.role, "billing:manage")) &&
    (href !== "/admin/subscribers" || can(user.role, "subscriber:read")) &&
    (!["/admin/business", "/admin/operations", "/admin/agents"].includes(href) || isFounder(user));

  return (
    <>
      <header className="site-header">
        <div className="shell">
          <Brand />
          <div className="row">
            <Link href="/app" className="small" style={{ marginRight: "0.75rem" }}>
              Student view
            </Link>
            <span className="small muted hide-sm">
              {user.email} · {user.role}
            </span>
            <form action={signOutAction}>
              <button className="btn small ghost" type="submit">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      <div className="mobile-nav" aria-label="Administration navigation">
        {GROUPS.flatMap((group) => group.links).filter((item) => canSeeLink(item.href)).map((item) => (
          <Link key={item.href} href={item.href}>
            {item.label}
          </Link>
        ))}
      </div>

      <div className="app-shell">
        <nav className="side-nav" aria-label="Administration">
          {GROUPS.map((group) => (
            <div className="group" key={group.label}>
              <span>{group.label}</span>
              {group.links
                .filter((link) => canSeeLink(link.href))
                .map((link) => (
                  <Link key={link.href} href={link.href}>
                    {link.label}
                  </Link>
                ))}
            </div>
          ))}
          <div className="group">
            <span>Access</span>
            <div className="small muted" style={{ padding: "0 0.6rem" }}>
              {user.role === "admin"
                ? "Full administrator"
                : user.role === "reviewer"
                  ? "Reviewer: content and certificates"
                  : "Support: read-only subscriber view"}
            </div>
          </div>
        </nav>
        <main id="main" className="app-main">
          {user.role === "admin" && !process.env.FOUNDER_USER_ID && <div className="notice" style={{ marginBottom: "1rem" }}>
            <strong>Founder setup required.</strong> To enable the founder command centre for this account, set <code>FOUNDER_USER_ID</code> to <code>{user.id}</code> in the server environment and restart the server. Configure this only for the founder&apos;s own account.
          </div>}
          {children}
        </main>
      </div>
    </>
  );
}
