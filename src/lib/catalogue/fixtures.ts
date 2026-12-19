/**
 * Catalogue facts below were read from the official Trinity College London pages
 * listed in `sourceUrl`. Only structure is seeded - qualification family,
 * instrument grouping, level names, exam formats and the syllabus document URL.
 *
 * No syllabus requirement text is seeded here. Requirement rows may only be added
 * by ingesting an approved source document (see docs/04-syllabus-intelligence.md).
 */
export type FamilyFixture = {
  code: "classical_jazz" | "rock_pop" | "theory" | "music_certificate" | "performance_diploma" | "theory_diploma" | "teaching_diploma";
  name: string;
  description: string;
  sourceUrl: string;
};

export type InstrumentFixture = {
  family: FamilyFixture["code"];
  code: string;
  name: string;
  category: "keyboard" | "strings" | "guitar" | "woodwind" | "brass" | "percussion" | "voice" | "theory" | "other";
  analysisProfile: "piano_midi" | "monophonic" | "percussion" | "voice" | "none";
  sourceUrl: string;
};

export const FAMILIES: FamilyFixture[] = [
  {
    code: "classical_jazz",
    name: "Classical & Jazz",
    description:
      "Graded music exams in classical and jazz styles, Initial to Grade 8, taken face-to-face or digitally.",
    sourceUrl: "https://www.trinitycollege.com/qualifications/music/grade-exams",
  },
  {
    code: "rock_pop",
    name: "Rock & Pop",
    description:
      "Graded rock and pop exams for bass, drums, guitar, keyboards and vocals, Initial to Grade 8.",
    sourceUrl: "https://www.trinitycollege.com/qualifications/music/rock-and-pop/grades",
  },
  {
    code: "theory",
    name: "Theory of Music",
    description: "Written and digital theory exams, Grades 1 to 8.",
    sourceUrl: "https://www.trinitycollege.com/qualifications/music/grade-exams/theory",
  },
  {
    code: "music_certificate",
    name: "Music Certificate Exams",
    description:
      "Performance-only certificate exams at Foundation, Intermediate and Advanced level, available face-to-face only.",
    sourceUrl: "https://www.trinitycollege.com/qualifications/music/music-certificate-exams",
  },
  {
    code: "performance_diploma",
    name: "Performance Diplomas",
    description:
      "ATCL, LTCL and FTCL performance diplomas for Classical and Rock & Pop pathways.",
    sourceUrl: "https://www.trinitycollege.com/qualifications/music/diplomas",
  },
  {
    code: "theory_diploma",
    name: "Theory of Music Diplomas",
    description: "AMusTCL and LMusTCL theory diplomas.",
    sourceUrl: "https://www.trinitycollege.com/qualifications/music/diplomas/theory",
  },
  {
    code: "teaching_diploma",
    name: "Teaching Diplomas",
    description: "ATCL and LTCL music teaching diplomas.",
    sourceUrl: "https://www.trinitycollege.com/qualifications/music/diplomas/teaching",
  },
];

const CJ = "https://www.trinitycollege.com/qualifications/music/grade-exams";
const EKO = `${CJ}/electronic-keyboard-organ`;
const RP = "https://www.trinitycollege.com/qualifications/music/rock-and-pop/grades";
const MC = "https://www.trinitycollege.com/qualifications/music/music-certificate-exams";

export const INSTRUMENTS: InstrumentFixture[] = [
  { family: "classical_jazz", code: "piano", name: "Piano", category: "keyboard", analysisProfile: "piano_midi", sourceUrl: `${CJ}/piano` },
  { family: "classical_jazz", code: "electronic_keyboard", name: "Electronic Keyboard", category: "keyboard", analysisProfile: "piano_midi", sourceUrl: EKO },
  { family: "classical_jazz", code: "organ", name: "Organ", category: "keyboard", analysisProfile: "piano_midi", sourceUrl: EKO },
  { family: "classical_jazz", code: "singing", name: "Singing", category: "voice", analysisProfile: "voice", sourceUrl: `${CJ}/singing` },
  { family: "classical_jazz", code: "violin", name: "Violin", category: "strings", analysisProfile: "monophonic", sourceUrl: `${CJ}/strings` },
  { family: "classical_jazz", code: "scottish_fiddle", name: "Scottish Traditional Fiddle", category: "strings", analysisProfile: "monophonic", sourceUrl: `${CJ}/strings` },
  { family: "classical_jazz", code: "viola", name: "Viola", category: "strings", analysisProfile: "monophonic", sourceUrl: `${CJ}/strings` },
  { family: "classical_jazz", code: "cello", name: "Cello", category: "strings", analysisProfile: "monophonic", sourceUrl: `${CJ}/strings` },
  { family: "classical_jazz", code: "double_bass", name: "Double Bass", category: "strings", analysisProfile: "monophonic", sourceUrl: `${CJ}/strings` },
  { family: "classical_jazz", code: "harp", name: "Harp", category: "strings", analysisProfile: "monophonic", sourceUrl: `${CJ}/strings` },
  { family: "classical_jazz", code: "classical_guitar", name: "Classical Guitar", category: "guitar", analysisProfile: "monophonic", sourceUrl: `${CJ}/classical-guitar` },
  { family: "classical_jazz", code: "acoustic_guitar", name: "Acoustic Guitar", category: "guitar", analysisProfile: "monophonic", sourceUrl: `${CJ}/acoustic-guitar` },
  { family: "classical_jazz", code: "flute", name: "Flute", category: "woodwind", analysisProfile: "monophonic", sourceUrl: `${CJ}/woodwind` },
  { family: "classical_jazz", code: "clarinet", name: "Clarinet", category: "woodwind", analysisProfile: "monophonic", sourceUrl: `${CJ}/woodwind` },
  { family: "classical_jazz", code: "oboe", name: "Oboe", category: "woodwind", analysisProfile: "monophonic", sourceUrl: `${CJ}/woodwind` },
  { family: "classical_jazz", code: "bassoon", name: "Bassoon", category: "woodwind", analysisProfile: "monophonic", sourceUrl: `${CJ}/woodwind` },
  { family: "classical_jazz", code: "saxophone", name: "Saxophone", category: "woodwind", analysisProfile: "monophonic", sourceUrl: `${CJ}/woodwind` },
  { family: "classical_jazz", code: "recorder", name: "Recorder", category: "woodwind", analysisProfile: "monophonic", sourceUrl: `${CJ}/woodwind` },
  { family: "classical_jazz", code: "jazz_flute", name: "Jazz Flute", category: "woodwind", analysisProfile: "monophonic", sourceUrl: `${CJ}/woodwind` },
  { family: "classical_jazz", code: "jazz_clarinet", name: "Jazz Clarinet", category: "woodwind", analysisProfile: "monophonic", sourceUrl: `${CJ}/woodwind` },
  { family: "classical_jazz", code: "jazz_saxophone", name: "Jazz Saxophone", category: "woodwind", analysisProfile: "monophonic", sourceUrl: `${CJ}/woodwind` },
  { family: "classical_jazz", code: "soprano_cornet", name: "E-flat Soprano Cornet", category: "brass", analysisProfile: "monophonic", sourceUrl: `${CJ}/brass` },
  { family: "classical_jazz", code: "trumpet", name: "Trumpet", category: "brass", analysisProfile: "monophonic", sourceUrl: `${CJ}/brass` },
  { family: "classical_jazz", code: "cornet", name: "Cornet", category: "brass", analysisProfile: "monophonic", sourceUrl: `${CJ}/brass` },
  { family: "classical_jazz", code: "flugelhorn", name: "Flugelhorn", category: "brass", analysisProfile: "monophonic", sourceUrl: `${CJ}/brass` },
  { family: "classical_jazz", code: "tenor_horn", name: "E-flat Tenor Horn", category: "brass", analysisProfile: "monophonic", sourceUrl: `${CJ}/brass` },
  { family: "classical_jazz", code: "french_horn", name: "French Horn", category: "brass", analysisProfile: "monophonic", sourceUrl: `${CJ}/brass` },
  { family: "classical_jazz", code: "trombone", name: "Trombone", category: "brass", analysisProfile: "monophonic", sourceUrl: `${CJ}/brass` },
  { family: "classical_jazz", code: "bass_trombone", name: "Bass Trombone", category: "brass", analysisProfile: "monophonic", sourceUrl: `${CJ}/brass` },
  { family: "classical_jazz", code: "euphonium", name: "Euphonium", category: "brass", analysisProfile: "monophonic", sourceUrl: `${CJ}/brass` },
  { family: "classical_jazz", code: "baritone_horn", name: "Baritone", category: "brass", analysisProfile: "monophonic", sourceUrl: `${CJ}/brass` },
  { family: "classical_jazz", code: "tuba", name: "Tuba", category: "brass", analysisProfile: "monophonic", sourceUrl: `${CJ}/brass` },
  { family: "classical_jazz", code: "eb_bass", name: "E-flat Bass", category: "brass", analysisProfile: "monophonic", sourceUrl: `${CJ}/brass` },
  { family: "classical_jazz", code: "bb_bass", name: "B-flat Bass", category: "brass", analysisProfile: "monophonic", sourceUrl: `${CJ}/brass` },
  { family: "classical_jazz", code: "drum_kit", name: "Drum Kit", category: "percussion", analysisProfile: "percussion", sourceUrl: `${CJ}/percussion` },
  { family: "classical_jazz", code: "snare_drum", name: "Snare Drum", category: "percussion", analysisProfile: "percussion", sourceUrl: `${CJ}/percussion` },
  { family: "classical_jazz", code: "timpani", name: "Timpani", category: "percussion", analysisProfile: "percussion", sourceUrl: `${CJ}/percussion` },
  { family: "classical_jazz", code: "tuned_percussion", name: "Tuned Percussion", category: "percussion", analysisProfile: "percussion", sourceUrl: `${CJ}/percussion` },

  { family: "rock_pop", code: "rp_bass", name: "Bass Guitar", category: "guitar", analysisProfile: "monophonic", sourceUrl: RP },
  { family: "rock_pop", code: "rp_drums", name: "Drums", category: "percussion", analysisProfile: "percussion", sourceUrl: RP },
  { family: "rock_pop", code: "rp_guitar", name: "Electric Guitar", category: "guitar", analysisProfile: "monophonic", sourceUrl: RP },
  { family: "rock_pop", code: "rp_keyboards", name: "Keyboards", category: "keyboard", analysisProfile: "piano_midi", sourceUrl: RP },
  { family: "rock_pop", code: "rp_vocals", name: "Vocals", category: "voice", analysisProfile: "voice", sourceUrl: RP },

  { family: "theory", code: "theory_of_music", name: "Theory of Music", category: "theory", analysisProfile: "none", sourceUrl: "https://www.trinitycollege.com/qualifications/music/grade-exams/theory" },

  { family: "music_certificate", code: "mc_piano", name: "Piano", category: "keyboard", analysisProfile: "piano_midi", sourceUrl: `${MC}/piano` },
  { family: "music_certificate", code: "mc_singing", name: "Singing", category: "voice", analysisProfile: "voice", sourceUrl: `${MC}/singing` },
  { family: "music_certificate", code: "mc_strings", name: "Strings", category: "strings", analysisProfile: "monophonic", sourceUrl: `${MC}/strings` },
  { family: "music_certificate", code: "mc_woodwind", name: "Woodwind", category: "woodwind", analysisProfile: "monophonic", sourceUrl: `${MC}/woodwind` },
  { family: "music_certificate", code: "mc_brass", name: "Brass", category: "brass", analysisProfile: "monophonic", sourceUrl: `${MC}/brass` },
  { family: "music_certificate", code: "mc_electronic_keyboard", name: "Electronic Keyboard", category: "keyboard", analysisProfile: "piano_midi", sourceUrl: `${MC}/electronic-keyboard` },
  { family: "music_certificate", code: "mc_harp", name: "Harp", category: "strings", analysisProfile: "monophonic", sourceUrl: `${MC}/harp` },
  { family: "music_certificate", code: "mc_guitar", name: "Guitar", category: "guitar", analysisProfile: "monophonic", sourceUrl: `${MC}/guitar` },
  { family: "music_certificate", code: "mc_percussion", name: "Drum Kit & Percussion", category: "percussion", analysisProfile: "percussion", sourceUrl: `${MC}/percussion` },
  { family: "music_certificate", code: "mc_organ", name: "Organ", category: "keyboard", analysisProfile: "piano_midi", sourceUrl: `${MC}/organ` },
  { family: "music_certificate", code: "mc_accordion", name: "Accordion", category: "other", analysisProfile: "monophonic", sourceUrl: `${MC}/accordion` },
  { family: "music_certificate", code: "mc_group", name: "Group Certificate", category: "other", analysisProfile: "none", sourceUrl: `${MC}/groups` },
];

export type LevelFixture = {
  family: FamilyFixture["code"];
  code: string;
  name: string;
  kind: "grade" | "certificate" | "diploma";
  ordinal: number;
  progressionRank: number | null;
};

function gradedLevels(family: FamilyFixture["code"]): LevelFixture[] {
  const levels: LevelFixture[] = [
    { family, code: "initial", name: "Initial", kind: "grade", ordinal: 0, progressionRank: 0 },
  ];
  for (let grade = 1; grade <= 8; grade += 1) {
    levels.push({
      family,
      code: `grade_${grade}`,
      name: `Grade ${grade}`,
      kind: "grade",
      ordinal: grade,
      progressionRank: grade,
    });
  }
  return levels;
}

export const LEVELS: LevelFixture[] = [
  ...gradedLevels("classical_jazz"),
  ...gradedLevels("rock_pop"),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map<LevelFixture>((grade) => ({
    family: "theory",
    code: `grade_${grade}`,
    name: `Grade ${grade}`,
    kind: "grade",
    ordinal: grade,
    progressionRank: grade,
  })),
  { family: "music_certificate", code: "foundation", name: "Foundation", kind: "certificate", ordinal: 1, progressionRank: null },
  { family: "music_certificate", code: "intermediate", name: "Intermediate", kind: "certificate", ordinal: 2, progressionRank: null },
  { family: "music_certificate", code: "advanced", name: "Advanced", kind: "certificate", ordinal: 3, progressionRank: null },
  { family: "performance_diploma", code: "atcl", name: "ATCL", kind: "diploma", ordinal: 1, progressionRank: null },
  { family: "performance_diploma", code: "ltcl", name: "LTCL", kind: "diploma", ordinal: 2, progressionRank: null },
  { family: "performance_diploma", code: "ftcl", name: "FTCL", kind: "diploma", ordinal: 3, progressionRank: null },
  { family: "theory_diploma", code: "amustcl", name: "AMusTCL", kind: "diploma", ordinal: 1, progressionRank: null },
  { family: "theory_diploma", code: "lmustcl", name: "LMusTCL", kind: "diploma", ordinal: 2, progressionRank: null },
  { family: "teaching_diploma", code: "atcl_teaching", name: "ATCL Teaching", kind: "diploma", ordinal: 1, progressionRank: null },
  { family: "teaching_diploma", code: "ltcl_teaching", name: "LTCL Teaching", kind: "diploma", ordinal: 2, progressionRank: null },
];

export type PathwayFixture = {
  family: FamilyFixture["code"];
  code: string;
  name: string;
  format: "face_to_face" | "digital" | "paper" | "on_demand" | "recital";
  description: string;
};

export const PATHWAYS: PathwayFixture[] = [
  { family: "classical_jazz", code: "face_to_face", name: "Face-to-face", format: "face_to_face", description: "In-person exam at a Trinity centre." },
  { family: "classical_jazz", code: "digital_technical_work", name: "Digital - Technical Work pathway", format: "digital", description: "Three pieces plus technical work, submitted as a recording." },
  { family: "classical_jazz", code: "digital_repertoire_only", name: "Digital - Repertoire-only pathway", format: "digital", description: "Four pieces, submitted as a recording." },
  { family: "rock_pop", code: "face_to_face", name: "Face-to-face", format: "face_to_face", description: "In-person Rock & Pop exam." },
  { family: "rock_pop", code: "digital", name: "Digital", format: "digital", description: "Recorded submission; session skills assessed within the performance." },
  { family: "theory", code: "paper", name: "Paper exam", format: "paper", description: "Written theory paper." },
  { family: "theory", code: "on_demand_digital", name: "On-demand digital", format: "on_demand", description: "Digital theory exam where available." },
  { family: "music_certificate", code: "face_to_face", name: "Face-to-face recital", format: "face_to_face", description: "Performance-only certificate exam, face-to-face only." },
  { family: "performance_diploma", code: "face_to_face", name: "Face-to-face", format: "recital", description: "Recital assessed in person." },
  { family: "performance_diploma", code: "digital", name: "Digital", format: "digital", description: "Recital submitted as a recording." },
];

export type SyllabusDocFixture = {
  family: FamilyFixture["code"];
  instrumentCode: string | null;
  title: string;
  sourceUrl: string;
  versionLabel: string;
  edition: string | null;
  note: string;
};

/**
 * Documents whose official URL has been confirmed. `versionLabel` is descriptive
 * only; the authoritative edition string must be transcribed from the PDF during
 * ingestion, which is why every row is seeded as a draft.
 */
export const SYLLABUS_DOCUMENTS: SyllabusDocFixture[] = [
  {
    family: "classical_jazz",
    instrumentCode: "piano",
    title: "Piano syllabus",
    sourceUrl: "https://www.trinitycollege.com/resource/?id=9079",
    versionLabel: "current",
    edition: "2023",
    note: "URL confirmed on the official Piano page. Requirement rows pending ingestion.",
  },
  {
    family: "classical_jazz",
    instrumentCode: "piano",
    title: "Piano repertoire list (all grades)",
    sourceUrl: "https://www.trinitycollege.com/resource/?id=10125",
    versionLabel: "current",
    edition: "2023",
    note: "Repertoire list PDF linked from the official Piano page.",
  },
  {
    family: "classical_jazz",
    instrumentCode: "violin",
    title: "Strings syllabus (face-to-face and digital)",
    sourceUrl: "https://p3.aprimocdn.net/trinitycollege/8e4e1641-2e41-4c33-9a55-b4d701482891?v=53b419680300",
    versionLabel: "current",
    edition: null,
    note: "PDF linked from the official Strings page; covers violin, fiddle, viola, cello, double bass and harp.",
  },
  {
    family: "classical_jazz",
    instrumentCode: null,
    title: "Woodwind syllabus",
    sourceUrl: "https://www.trinitycollege.com/resource/?id=7385",
    versionLabel: "current",
    edition: null,
    note: "Family-wide until per-instrument requirements are ingested.",
  },
  {
    family: "classical_jazz",
    instrumentCode: null,
    title: "Jazz Woodwind syllabus",
    sourceUrl: "https://www.trinitycollege.com/resource/?id=7383",
    versionLabel: "current",
    edition: null,
    note: "Covers jazz flute, jazz clarinet and jazz saxophone.",
  },
  {
    family: "classical_jazz",
    instrumentCode: null,
    title: "Brass syllabus",
    sourceUrl: "https://www.trinitycollege.com/resource/?id=8403",
    versionLabel: "2024",
    edition: "2024",
    note: "Official page states the 2024 syllabus is current.",
  },
  {
    family: "classical_jazz",
    instrumentCode: null,
    title: "Drum Kit & Percussion syllabus",
    sourceUrl: "https://www.trinitycollege.com/resource/?id=8828",
    versionLabel: "current",
    edition: "2020",
    note: "Official page states the syllabus has no end date.",
  },
  {
    family: "classical_jazz",
    instrumentCode: "electronic_keyboard",
    title: "Electronic Keyboard & Organ syllabus",
    sourceUrl: "https://www.trinitycollege.com/resource/?id=8496",
    versionLabel: "current",
    edition: "2019",
    note: "Official page states the syllabus remains valid indefinitely.",
  },
  {
    family: "classical_jazz",
    instrumentCode: "classical_guitar",
    title: "Classical Guitar syllabus",
    sourceUrl: "https://www.trinitycollege.com/resource/?id=8862",
    versionLabel: "current",
    edition: "2020",
    note: "Official page states the syllabus remains valid indefinitely.",
  },
  {
    family: "theory",
    instrumentCode: "theory_of_music",
    title: "Theory of Music syllabus",
    sourceUrl: "https://www.trinitycollege.com/resource/?id=2886",
    versionLabel: "current",
    edition: null,
    note: "Grades 1-8 theory syllabus linked from the official Theory of Music page.",
  },
  {
    family: "rock_pop",
    instrumentCode: null,
    title: "Rock & Pop digital exam syllabus",
    sourceUrl: "https://www.trinitycollege.com/resource/?id=9167",
    versionLabel: "current",
    edition: null,
    note: "Digital exam requirements; instrument syllabuses are listed separately.",
  },
  {
    family: "rock_pop",
    instrumentCode: "rp_bass",
    title: "Rock & Pop Bass syllabus",
    sourceUrl: "https://www.trinitycollege.com/resource/?id=7897",
    versionLabel: "current",
    edition: null,
    note: "Linked from the official Rock & Pop grades page.",
  },
  {
    family: "rock_pop",
    instrumentCode: "rp_drums",
    title: "Rock & Pop Drums syllabus",
    sourceUrl: "https://www.trinitycollege.com/resource/?id=7898",
    versionLabel: "current",
    edition: null,
    note: "Linked from the official Rock & Pop grades page.",
  },
  {
    family: "rock_pop",
    instrumentCode: "rp_guitar",
    title: "Rock & Pop Guitar syllabus",
    sourceUrl: "https://www.trinitycollege.com/resource/?id=7899",
    versionLabel: "current",
    edition: null,
    note: "Linked from the official Rock & Pop grades page.",
  },
  {
    family: "rock_pop",
    instrumentCode: "rp_keyboards",
    title: "Rock & Pop Keyboards syllabus",
    sourceUrl: "https://www.trinitycollege.com/resource/?id=7900",
    versionLabel: "current",
    edition: null,
    note: "Linked from the official Rock & Pop grades page.",
  },
  {
    family: "rock_pop",
    instrumentCode: "rp_vocals",
    title: "Rock & Pop Vocals syllabus",
    sourceUrl: "https://www.trinitycollege.com/resource/?id=7901",
    versionLabel: "current",
    edition: null,
    note: "Linked from the official Rock & Pop grades page.",
  },
];

/** Our own access policy: these levels may be entered without prior evidence. */
export const ENTRY_POINT_LEVELS = new Set(["initial", "grade_1"]);
