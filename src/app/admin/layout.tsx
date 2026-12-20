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
        {GROUPS.flatMap((group) => group.links).filter((item) => item.href !== "/admin/business" || isFounder(user)).map((item) => (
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
                .filter((link) => (link.href !== "/admin/plans" || can(user.role, "billing:manage")) && (link.href !== "/admin/business" || isFounder(user)))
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
          {children}
        </main>
      </div>
    </>
  );
}
