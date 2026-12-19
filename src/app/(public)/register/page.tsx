import Link from "next/link";
import { registerAction } from "@/app/actions/auth";

export const dynamic = "force-dynamic";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <div className="shell" style={{ paddingBlock: "3.5rem 4rem" }}>
      <div className="split">
        <div>
          <div className="eyebrow">Start</div>
          <h1 style={{ marginTop: "0.4rem" }}>Create your learning profile</h1>
          <p className="lede" style={{ marginTop: "1rem" }}>
            One profile holds your qualification, instrument, grade, practice history and
            certificates. You can study more than one instrument - access and progress are tracked
            separately for each.
          </p>
          <div className="notice" style={{ marginTop: "1.5rem" }}>
            <strong>Independent platform.</strong> Cadence Academy prepares you for Trinity
            qualifications but is not Trinity College London, does not book official exams, and does
            not issue Trinity certificates.
          </div>
          <ul className="small muted" style={{ marginTop: "1.5rem", paddingLeft: "1.1rem", lineHeight: 2 }}>
            <li>Recordings only with your consent, deletable at any time.</li>
            <li>Certificates visible only to you and the reviewer.</li>
            <li>No payment is taken at registration.</li>
          </ul>
        </div>

        <div>
          {error && <div className="alert" role="alert">{error}</div>}
          <form action={registerAction} className="card">
            <div className="field">
              <label htmlFor="fullName">Full name</label>
              <input id="fullName" name="fullName" type="text" autoComplete="name" required minLength={2} />
            </div>
            <div className="field">
              <label htmlFor="email">Email</label>
              <input id="email" name="email" type="email" autoComplete="email" required />
            </div>
            <div className="field">
              <label htmlFor="countryCode">Country (optional, 2 letters)</label>
              <input id="countryCode" name="countryCode" type="text" maxLength={2} placeholder="SG" />
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={10}
                aria-describedby="password-help"
              />
              <span id="password-help" className="small muted">
                At least 10 characters, including a letter and a number.
              </span>
            </div>
            <label className="check">
              <input type="checkbox" name="terms" required />
              <span>
                I accept the <Link href="/legal/terms">terms and privacy notice</Link>, including
                that this is an independent platform and mock feedback is unofficial.
              </span>
            </label>
            <button className="btn" type="submit" style={{ width: "100%" }}>
              Create account
            </button>
            <p className="small muted" style={{ marginTop: "0.9rem", marginBottom: 0 }}>
              Already have an account? <Link href="/signin">Sign in</Link>.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
