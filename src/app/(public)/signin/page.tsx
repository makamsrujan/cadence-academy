import Link from "next/link";
import { redirect } from "next/navigation";
import { signInAction } from "@/app/actions/auth";
import { getCurrentUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) redirect("/app");
  const { error, next } = await searchParams;

  return (
    <div className="shell" style={{ paddingBlock: "4rem", maxWidth: 520 }}>
      <div className="eyebrow">Welcome back</div>
      <h1 style={{ fontSize: "2.2rem", marginTop: "0.4rem" }}>Sign in</h1>
      <p className="small muted">Continue where you left off.</p>

      {error && <div className="alert" role="alert">{error}</div>}

      <form action={signInAction} className="card" style={{ marginTop: "1.5rem" }}>
        <input type="hidden" name="next" value={next ?? "/app"} />
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
        <button className="btn" type="submit" style={{ width: "100%" }}>
          Sign in
        </button>
      </form>

      <p className="small muted" style={{ marginTop: "1.25rem" }}>
        New here? <Link href="/register">Create an account</Link>.
      </p>
    </div>
  );
}
