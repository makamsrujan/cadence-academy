import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Help" };

const FAQ = [
  {
    q: "Is this an official Trinity College London service?",
    a: "No. Cadence Academy is independent. We teach towards publicly available Trinity syllabuses, but we are not affiliated with Trinity, we do not book exams, and mock results are not Trinity results.",
  },
  {
    q: "Why can I only enter certain grades?",
    a: "Our platform policy requires evidence of the previous grade before unlocking the next one. It is our policy for teaching quality and fraud prevention - not a Trinity entry requirement. Upload a certificate and a reviewer will verify it.",
  },
  {
    q: "I already hold a higher grade. Can I start there?",
    a: "Yes. Upload the certificate for the grade you hold for that instrument and request placement. Access is tracked per qualification and per instrument, so a piano certificate does not unlock violin.",
  },
  {
    q: "How accurate is the playing feedback?",
    a: "MIDI input is compared note-by-note against the exercise and is the most reliable mode. Monophonic audio (single-line instruments and voice) uses pitch and onset tracking and is reliable in a quiet room. Polyphonic audio transcription is not offered, because we cannot validate it reliably.",
  },
  {
    q: "Do you keep my recordings?",
    a: "Only if you choose to keep them for progress tracking. You can delete a recording from the practice studio; deletion is immediate and removes the stored file.",
  },
  {
    q: "Are the books and scores included?",
    a: "Only material we have the right to distribute. Official Trinity books and graded repertoire are linked to retailers rather than reproduced.",
  },
];

export default function HelpPage() {
  return (
    <div className="shell" style={{ paddingBlock: "3rem 4rem" }}>
      <div className="eyebrow">Support</div>
      <h1 style={{ marginTop: "0.5rem" }}>Help</h1>
      <p className="lede" style={{ marginTop: "1rem" }}>
        Straight answers about what this platform is, what it is not, and how access works.
      </p>

      <div className="grid cols-2" style={{ marginTop: "2.5rem" }}>
        <div className="stack">
          {FAQ.map((item) => (
            <details key={item.q} className="card flat">
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>{item.q}</summary>
              <p className="small muted" style={{ marginTop: "0.6rem", marginBottom: 0 }}>
                {item.a}
              </p>
            </details>
          ))}
        </div>
        <div className="card">
          <h3>Contact</h3>
          <p className="small muted">
            Support is handled by the academy team. Include your account email, the qualification and
            the grade in question so we can look at the right entitlement.
          </p>
          <p className="small">
            <a href="mailto:support@example.com">support@example.com</a>
          </p>
          <hr className="rule" style={{ margin: "1.25rem 0" }} />
          <h3>Booking a real exam</h3>
          <p className="small muted" style={{ marginBottom: 0 }}>
            Examinations are booked directly with Trinity College London or a registered exam centre.
            This platform does not register candidates.{" "}
            <a href="https://www.trinitycollege.com/book-exam" target="_blank" rel="noreferrer noopener">
              Trinity booking page &nearr;
            </a>
          </p>
        </div>
      </div>

      <p className="small muted" style={{ marginTop: "2rem" }}>
        Looking for the catalogue? <Link href="/qualifications">Browse qualifications</Link>.
      </p>
    </div>
  );
}
