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
              Practise music with original exercises and note-by-note feedback. We are building
              structured qualification pathways, with verified sources and reviewed lessons, one
              pathway at a time.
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
              do not enter candidates for official examinations. You can choose your own starting
              level; a previous certificate is not required to study here.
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
              <h3>Learn with a structured pathway</h3>
              <p className="small muted">
                Qualification-specific courses and tutor content require source and educational
                review before publication. Availability depends on the pathway.
              </p>
            </div>
            <div>
              <div className="numbered">03</div>
              <h3>Play, and be told what changed</h3>
              <p className="small muted">
                Try original exercises with MIDI or a virtual keyboard and review note and
                timing feedback. The microphone monitor is experimental and monophonic.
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
          <strong>About the catalogue:</strong> catalogue entries are not a claim that a complete
          course is available. Course publication depends on official source verification, review
          and complete coverage.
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
              The practice studio compares captured notes with an exercise and can report missed
              notes, pitch and timing. Low-confidence results are identified, and the live microphone
              monitor does not score your performance.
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
                Practice feedback
              </div>
              <p className="small" style={{ margin: "0.7rem 0 0" }}>
                Review matched, missed and extra notes, timing and duration when supported.
              </p>
            </div>
            <div className="card" style={{ background: "rgba(247,242,232,0.06)", borderColor: "rgba(247,242,232,0.2)", color: "var(--paper)" }}>
              <div className="badge" style={{ color: "var(--brass-light)", borderColor: "rgba(216,178,100,0.4)" }}>
                Next step
              </div>
              <p className="small" style={{ margin: "0.7rem 0 0" }}>
                Use the feedback to choose what to practise again.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="shell" style={{ paddingBlock: "4rem" }}>
        <div className="split">
          <div>
            <div className="eyebrow">Membership</div>
            <h2 style={{ marginTop: "0.5rem" }}>Membership for structured learning</h2>
            <p className="lede" style={{ marginTop: "1rem" }}>
              Eligible paid membership is intended to unlock available qualification courses,
              teaching resources and unofficial assessments. General practice remains available
              without a Trinity course entitlement.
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
                    {process.env.PUBLIC_PRICING_APPROVED === "true" ? money(plan.amountCents, plan.currency) : "Price pending"}
                  </div>
                </div>
              ))}
            </div>
            <p className="small muted" style={{ marginTop: "1rem", marginBottom: 0 }}>
              {process.env.PUBLIC_PRICING_APPROVED === "true" ? "Prices may vary by region and tax." : "Subscription pricing is being finalised."}
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
