import Link from "next/link";
import { listFamilies, listPublishedPlans } from "@/server/catalogue";

export const dynamic = "force-dynamic";

function money(cents: number, currency: string) {
  return new Intl.NumberFormat("en", { style: "currency", currency }).format(cents / 100);
}

export default async function HomePage() {
  const [families, plans] = await Promise.all([listFamilies(), listPublishedPlans()]);
  const graded = families.filter((family) => family.levelNames.length > 0);

  return (
    <>
      <section className="hero">
        <div className="shell split">
          <div>
            <div className="eyebrow">Independent Trinity-aligned academy</div>
            <h1>
              Learn the instrument you love,
              <br />
              to the standard you are aiming for.
            </h1>
            <p className="lede" style={{ marginTop: "1.25rem" }}>
              A complete, syllabus-mapped course for your exact qualification, instrument and
              grade: AI-led lessons, a tutor that knows the syllabus, listening-based practice
              feedback, and unofficial mock examinations that show you what to fix next.
            </p>
            <div className="hero-actions">
              <Link href="/register" className="btn">
                Create a learning profile
              </Link>
              <Link href="/qualifications" className="btn ghost">
                Browse qualifications
              </Link>
            </div>
            <p className="small muted" style={{ marginTop: "1.5rem", maxWidth: "52ch" }}>
              Cadence Academy is an independent platform. We are not Trinity College London and we
              do not enter candidates for official examinations. Grade access follows our own
              published policy, not a Trinity requirement.
            </p>
          </div>
          <aside className="hero-aside" aria-label="How the academy works">
            <div>
              <div className="numbered">01</div>
              <h3>Choose the real qualification</h3>
              <p className="small muted">
                Qualification family, instrument, grade and examination pathway - including the
                difference between face-to-face and digital formats.
              </p>
            </div>
            <div>
              <div className="numbered">02</div>
              <h3>Study with a tutor that has the syllabus</h3>
              <p className="small muted">
                Every lesson is mapped to a specific syllabus requirement, so explanations,
                demonstrations and practice tasks stay inside the official scope.
              </p>
            </div>
            <div>
              <div className="numbered">03</div>
              <h3>Play, and be told what changed</h3>
              <p className="small muted">
                MIDI or microphone input, note and rhythm comparison against the exercise, and
                feedback that names the bar, the beat and the fix.
              </p>
            </div>
          </aside>
        </div>
      </section>

      <section className="shell" style={{ paddingBlock: "4rem" }}>
        <div className="spread" style={{ alignItems: "baseline" }}>
          <div>
            <div className="eyebrow">The catalogue</div>
            <h2 style={{ marginTop: "0.5rem" }}>Seven qualification families, one academy</h2>
          </div>
          <Link href="/qualifications" className="small">
            See the full catalogue &rarr;
          </Link>
        </div>
        <div className="grid cols-3" style={{ marginTop: "2rem" }}>
          {graded.slice(0, 6).map((family) => (
            <Link key={family.id} href={`/qualifications/${family.code}`} className="card">
              <div className="spread">
                <h3>{family.name}</h3>
                <span className="badge brass">{family.instrumentCount} instruments</span>
              </div>
              <p className="small muted" style={{ marginTop: "0.6rem" }}>
                {family.description}
              </p>
              <p className="small" style={{ marginBottom: 0 }}>
                {family.levelNames.slice(0, 4).join(" · ")}
                {family.levelNames.length > 4 ? " · …" : ""}
              </p>
            </Link>
          ))}
        </div>
        <div className="notice" style={{ marginTop: "2rem" }}>
          <strong>Catalogue integrity:</strong> every qualification, instrument grouping and
          syllabus document on this platform links to the official Trinity source it came from.
          Courses are only marked syllabus-complete after each mandatory requirement has a
          published, reviewed lesson.
        </div>
      </section>

      <section style={{ background: "var(--forest)", color: "var(--paper)", paddingBlock: "4rem" }}>
        <div className="shell split">
          <div>
            <div className="eyebrow" style={{ color: "var(--brass-light)" }}>
              Musical intelligence
            </div>
            <h2 style={{ marginTop: "0.5rem" }}>
              Feedback that names the note, not just the score
            </h2>
            <p style={{ color: "rgba(247,242,232,0.78)", marginTop: "1rem" }}>
              “Bar 2, beat 3: played F instead of F sharp. Loop that bar hands separately at 70%
              tempo, then rejoin the phrase.” That is the level of detail the practice studio aims
              for - and where the signal is not good enough, it says so rather than inventing a
              mistake.
            </p>
            <p className="small" style={{ color: "rgba(247,242,232,0.6)" }}>
              Piano and keyboards use MIDI where available. Monophonic instruments use pitch and
              onset tracking. Polyphonic audio transcription is deliberately not claimed.
            </p>
            <Link href="/register" className="btn brass" style={{ marginTop: "1rem" }}>
              Try the practice studio
            </Link>
          </div>
          <div className="grid" style={{ gap: "1rem" }}>
            <div className="card" style={{ background: "rgba(247,242,232,0.06)", borderColor: "rgba(247,242,232,0.2)", color: "var(--paper)" }}>
              <div className="badge" style={{ color: "var(--brass-light)", borderColor: "rgba(216,178,100,0.4)" }}>
                Detected
              </div>
              <p className="small" style={{ margin: "0.7rem 0 0" }}>
                4 notes missed · 2 wrong pitches · timing within 38 ms on 82% of notes
              </p>
            </div>
            <div className="card" style={{ background: "rgba(247,242,232,0.06)", borderColor: "rgba(247,242,232,0.2)", color: "var(--paper)" }}>
              <div className="badge" style={{ color: "var(--brass-light)", borderColor: "rgba(216,178,100,0.4)" }}>
                Next step
              </div>
              <p className="small" style={{ margin: "0.7rem 0 0" }}>
                Practise bar 5 with the metronome at 63 BPM, then play the whole phrase twice.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="shell" style={{ paddingBlock: "4rem" }}>
        <div className="split">
          <div>
            <div className="eyebrow">Membership</div>
            <h2 style={{ marginTop: "0.5rem" }}>One subscription, the whole academy</h2>
            <p className="lede" style={{ marginTop: "1rem" }}>
              Premium membership covers the courses, the AI tutor, the practice studio, the
              grade-specific resource library and unofficial mock examinations. General practice
              remains available without a Trinity course entitlement.
            </p>
            <Link href="/pricing" className="btn ghost" style={{ marginTop: "0.5rem" }}>
              Compare plans
            </Link>
          </div>
          <div className="card">
            <div className="eyebrow">Current plans</div>
            <div className="stack" style={{ marginTop: "1rem" }}>
              {plans.length === 0 && <p className="muted">Plans are being configured.</p>}
              {plans.map((plan) => (
                <div key={plan.id} className="spread" style={{ borderBottom: "1px solid var(--paper-line)", paddingBottom: "0.75rem" }}>
                  <div>
                    <strong>{plan.name}</strong>
                    <div className="small muted">
                      Billed {plan.interval === "month" ? "monthly" : "annually"}
                    </div>
                  </div>
                  <div className="display" style={{ fontSize: "1.4rem" }}>
                    {money(plan.amountCents, plan.currency)}
                  </div>
                </div>
              ))}
            </div>
            <p className="small muted" style={{ marginTop: "1rem", marginBottom: 0 }}>
              Prices are managed in the platform administration and may vary by region and tax.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
