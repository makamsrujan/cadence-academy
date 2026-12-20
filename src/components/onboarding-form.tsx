"use client";

import { useState } from "react";
import { enrolAction } from "@/app/actions/enrolment";

type Family = { id: string; name: string; code: string };
type Instrument = { id: string; familyId: string; name: string; analysisProfile: string };
type Level = { id: string; familyId: string; name: string; kind: string; progressionRank: number | null };

export function OnboardingForm({
  families,
  instruments,
  levels,
}: {
  families: Family[];
  instruments: Instrument[];
  levels: Level[];
}) {
  const [familyId, setFamilyId] = useState(families[0]?.id ?? "");
  const familyInstruments = instruments.filter((instrument) => instrument.familyId === familyId);
  const familyLevels = levels
    .filter((level) => level.familyId === familyId)
    .sort((a, b) => (a.progressionRank ?? 99) - (b.progressionRank ?? 99));
  const [instrumentId, setInstrumentId] = useState(familyInstruments[0]?.id ?? "");

  const selectedInstrument = instruments.find((instrument) => instrument.id === instrumentId);

  return (
    <form action={enrolAction} className="card">
      <div className="field">
        <label htmlFor="familyId">Qualification family</label>
        <select
          id="familyId"
          name="familyId"
          value={familyId}
          onChange={(event) => {
            const next = event.target.value;
            setFamilyId(next);
            const first = instruments.find((instrument) => instrument.familyId === next);
            setInstrumentId(first?.id ?? "");
          }}
        >
          {families.map((family) => (
            <option key={family.id} value={family.id}>
              {family.name}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="instrumentId">Instrument or subject</label>
        <select
          id="instrumentId"
          name="instrumentId"
          value={instrumentId}
          onChange={(event) => setInstrumentId(event.target.value)}
          required
        >
          {familyInstruments.map((instrument) => (
            <option key={instrument.id} value={instrument.id}>
              {instrument.name}
            </option>
          ))}
        </select>
        {selectedInstrument && (
          <span className="small muted">
            Analysis profile: {selectedInstrument.analysisProfile.replace("_", " ")}
          </span>
        )}
      </div>

      <div className="field">
        <label htmlFor="levelId">Starting grade or level</label>
        <select id="levelId" name="levelId" required>
          {familyLevels.map((level) => (
            <option key={level.id} value={level.id}>
              {level.name}
            </option>
          ))}
        </select>
        <span className="small muted">
          Choose the level that fits your experience; no previous certificate is required.
          Selection does not confirm a course is available or grant a paid subscription.
        </span>
      </div>

      <button className="btn" type="submit">
        Enrol
      </button>
    </form>
  );
}
