import Link from "next/link";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import { consentRecords, practiceSessions, studentProfiles, tutorMemories } from "@/db/schema";
import { updateProfileAction } from "@/app/actions/enrolment";
import { deleteRecordingAction } from "@/app/actions/practice-data";
import { requireUser } from "@/server/session";
import { clearTutorMemoryAction } from "@/app/actions/progress";

export const dynamic = "force-dynamic";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; deleted?: string; error?: string }>;
}) {
  const user = await requireUser("/app/settings");
  const messages = await searchParams;
  const db = await getDb();

  const [profile] = await db.select().from(studentProfiles).where(eq(studentProfiles.userId, user.id)).limit(1);

  const [memories] = await Promise.all([
    db
      .select({ id: tutorMemories.id, label: tutorMemories.label, kind: tutorMemories.kind, lastSeenAt: tutorMemories.lastSeenAt })
      .from(tutorMemories)
      .where(eq(tutorMemories.userId, user.id))
      .orderBy(desc(tutorMemories.lastSeenAt))
      .limit(12),
  ]);

  const [consents, recordings] = await Promise.all([
    db
      .select({
        id: consentRecords.id,
        kind: consentRecords.kind,
        policyVersion: consentRecords.policyVersion,
        grantedAt: consentRecords.grantedAt,
        revokedAt: consentRecords.revokedAt,
      })
      .from(consentRecords)
      .where(eq(consentRecords.userId, user.id))
      .orderBy(desc(consentRecords.grantedAt))
      .limit(10),
    db
      .select({
        id: practiceSessions.id,
        startedAt: practiceSessions.startedAt,
        source: practiceSessions.source,
      })
      .from(practiceSessions)
      .where(and(eq(practiceSessions.userId, user.id), isNotNull(practiceSessions.recordingPath)))
      .orderBy(desc(practiceSessions.startedAt))
      .limit(20),
  ]);

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Account</div>
          <h1 style={{ fontSize: "2.1rem", marginTop: "0.3rem" }}>Settings</h1>
        </div>
        <span className="badge">{user.role}</span>
      </div>

      {messages.saved && <div className="card flat" style={{ marginBottom: "1rem" }}>Profile saved.</div>}
      {messages.deleted && (
        <div className="card flat" style={{ marginBottom: "1rem" }}>
          Recording deleted from private storage.
        </div>
      )}
      {messages.error && (
        <div className="alert" role="alert">
          {messages.error}
        </div>
      )}

      <div className="split">
        <form action={updateProfileAction} className="card">
          <div className="eyebrow">Learning profile</div>

          <div className="field" style={{ marginTop: "0.75rem" }}>
            <label htmlFor="displayName">Display name</label>
            <input
              id="displayName"
              name="displayName"
              defaultValue={profile?.displayName ?? user.fullName}
              maxLength={120}
            />
          </div>

          <div className="field">
            <label htmlFor="timezone">Time zone</label>
            <input id="timezone" name="timezone" defaultValue={profile?.timezone ?? "UTC"} maxLength={64} />
            <span className="small muted">Used for dates in your progress views.</span>
          </div>

          <div className="field">
            <label htmlFor="weeklyGoalMinutes">Optional weekly practice goal (minutes)</label>
            <input
              id="weeklyGoalMinutes"
              name="weeklyGoalMinutes"
              type="number"
              min="0"
              max="3000"
              defaultValue={profile?.weeklyGoalMinutes ?? ""}
            />
            <span className="small muted">
              A goal is a personal target only. Nothing locks or expires if you miss a week - learning
              here is self-paced.
            </span>
          </div>

          <label className="check">
            <input type="checkbox" name="practiceReminders" defaultChecked={profile?.practiceReminders ?? false} />{" "}
            Email me practice reminders
          </label>
          <label className="check">
            <input type="checkbox" name="marketingOptIn" defaultChecked={profile?.marketingOptIn ?? false} />{" "}
            Send occasional product news
          </label>
          <label className="check">
            <input type="checkbox" name="aiTutorConsent" defaultChecked={profile?.aiTutorConsent ?? true} />{" "}
            Let the AI tutor remember topics I ask about
          </label>
          <label className="check">
            <input type="checkbox" name="voiceInputConsent" defaultChecked={profile?.voiceInputConsent ?? true} />{" "}
            Allow microphone input in the classroom
          </label>

          <button className="btn" type="submit" style={{ marginTop: "0.75rem" }}>
            Save profile
          </button>
        </form>

        <div>
          <div className="card">
            <div className="eyebrow">Privacy and recordings</div>
            <p className="small" style={{ marginTop: "0.5rem" }}>
              Microphone audio is analysed to produce feedback and is discarded after analysis by
              default. If a recording is retained, it is stored privately, readable only by you, and can
              be deleted here at any time.
            </p>
            {recordings.length === 0 ? (
              <p className="small muted">No stored recordings on this account.</p>
            ) : (
              <ul className="list">
                {recordings.map((recording) => (
                  <li key={recording.id} className="list-item">
                    <div>
                      <h4>{recording.source} attempt</h4>
                      <p>{recording.startedAt.toISOString().slice(0, 16).replace("T", " ")}</p>
                    </div>
                    <form action={deleteRecordingAction}>
                      <input type="hidden" name="sessionId" value={recording.id} />
                      <button className="btn small danger" type="submit">
                        Delete
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="card flat" style={{ marginTop: "1rem" }}>
            <div className="eyebrow">What the tutor remembers</div>
            {memories.length === 0 ? (
              <p className="small muted" style={{ marginBottom: 0 }}>
                No teaching memory yet. Questions you ask in the classroom are summarised here as
                topics, never as audio recordings.
              </p>
            ) : (
              <>
                <ul className="small" style={{ margin: "0.6rem 0", paddingLeft: "1.1rem" }}>
                  {memories.map((memory) => (
                    <li key={memory.id}>{memory.label}</li>
                  ))}
                </ul>
                <form action={clearTutorMemoryAction}>
                  <button className="btn small ghost" type="submit">
                    Delete teaching memory
                  </button>
                </form>
              </>
            )}
          </div>

          <div className="card flat" style={{ marginTop: "1rem" }}>
            <div className="eyebrow">Consent history</div>
            {consents.length === 0 ? (
              <p className="small muted" style={{ marginTop: "0.4rem" }}>
                No consent has been recorded. Audio analysis asks for consent every time until one is
                recorded.
              </p>
            ) : (
              <table className="data">
                <tbody>
                  {consents.map((consent) => (
                    <tr key={consent.id}>
                      <td className="small">{consent.kind}</td>
                      <td className="small muted">policy {consent.policyVersion}</td>
                      <td className="small">{consent.grantedAt.toISOString().slice(0, 10)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="card flat" style={{ marginTop: "1rem" }}>
            <div className="eyebrow">Account</div>
            <dl className="kv" style={{ marginTop: "0.4rem" }}>
              <div>
                <dt>Email</dt>
                <dd>{user.email}</dd>
              </div>
              <div>
                <dt>Role</dt>
                <dd>{user.role}</dd>
              </div>
              <div>
                <dt>Password</dt>
                <dd className="small">
                  Password changes are handled by support while self-service reset is being built.{" "}
                  <Link href="/help">Contact support</Link>.
                </dd>
              </div>
            </dl>
            <p className="small muted" style={{ marginBottom: 0 }}>
              Data deletion: request full account deletion through support. Certificate files and
              recordings are removed from storage, and the audit record of the deletion is retained.
            </p>
          </div>
        </div>
      </div>

      <div className="notice" style={{ marginTop: "1.5rem" }}>
        <strong>Younger learners.</strong> Accounts for under-18 learners are managed with a guardian.
        A guardian must accept the terms and control recording consent; contact support to convert an
        account.
      </div>
    </>
  );
}
