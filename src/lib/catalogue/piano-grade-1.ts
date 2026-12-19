/**
 * Reference syllabus data for Trinity Classical & Jazz Piano, Grade 1.
 *
 * Every requirement and repertoire row below was transcribed from the official
 * Trinity publications named in PIANO_GRADE_1_SOURCES, and each row cites the
 * page it came from. Nothing here is inferred: if a detail is not stated on the
 * cited page it is not recorded. Teaching notes and learning objectives are our
 * own platform-authored teaching design, not official syllabus text.
 *
 * This file is the input to `scripts/seed-reference-course.ts`. It is data, not
 * policy - changing a requirement still requires a verified document and human
 * approval in the database.
 */
import type { requirementSection } from "@/db/schema";

type Section = (typeof requirementSection.enumValues)[number];

export type SourceDocumentSeed = {
  key: "piano_syllabus" | "piano_repertoire";
  title: string;
  sourceUrl: string;
  documentType: "syllabus" | "repertoire_list";
  edition: string;
  versionLabel: string;
  pageCount: number;
  effectiveFrom: string | null;
  effectiveUntil: string | null;
  notes: string;
};

export const PIANO_GRADE_1_SOURCES: SourceDocumentSeed[] = [
  {
    key: "piano_syllabus",
    title: "Piano syllabus - face-to-face and digital exams",
    sourceUrl: "https://www.trinitycollege.com/resource/?id=9079",
    documentType: "syllabus",
    edition: "2023",
    versionLabel: "2023 (online edition February 2026)",
    pageCount: 131,
    effectiveFrom: null,
    effectiveUntil: null,
    notes:
      "Official Trinity PDF retrieved from the Piano page (resource id 9079), 131 pages, SHA-256 recorded at import. Grade 1 requirements transcribed from pages 31-32 (digital technical work pathway), 57-59 (digital repertoire-only pathway) and 100-102 (face-to-face). Effective dates are not stated in the document, so none are recorded here.",
  },
  {
    key: "piano_repertoire",
    title: "Piano repertoire list - face-to-face and digital graded exams from 2023",
    sourceUrl: "https://www.trinitycollege.com/resource/?id=10125",
    documentType: "repertoire_list",
    edition: "2023",
    versionLabel: "August 2026 update",
    pageCount: 38,
    effectiveFrom: null,
    effectiveUntil: null,
    notes:
      "Official Trinity repertoire list linked from the Piano page (resource id 10125), 38 pages. Grade 1 entries transcribed from pages 6-8. Book codes are recorded exactly as printed; no score, recording or book file is stored.",
  },
];

export type RequirementSeed = {
  code: string;
  pathway: "face_to_face" | "digital_technical_work" | "digital_repertoire_only" | null;
  section: Section;
  category: string;
  statement: string;
  pageRef: string;
  isMandatory: boolean;
  learningObjectives: string[];
  teachingNotes: string;
  demoRequirements: string[];
  practiceGuidance: string;
  mockActivity: string;
};

export const PIANO_GRADE_1_REQUIREMENTS: RequirementSeed[] = [
  {
    code: "G1-F2F-P1",
    pathway: "face_to_face",
    section: "performance",
    category: "repertoire",
    statement:
      "Perform a programme of three pieces chosen from the Piano Grade 1 repertoire list. Only one duet may be chosen.",
    pageRef: "p.100",
    isMandatory: true,
    learningObjectives: [
      "Prepare three pieces from the current Grade 1 repertoire list.",
      "Play a balanced programme from a single grade-1 list.",
      "Include no more than one duet.",
    ],
    teachingNotes:
      "Repertoire choice is the student's, within the official list. Teach the selection rules explicitly so a student does not arrive with an invalid programme. Own composition may replace one listed piece - see G1-F2F-P2.",
    demoRequirements: [
      "Demonstrate how to read the repertoire list entry for a chosen piece, including book code.",
      "Demonstrate the opening bars of a representative piece at performance tempo.",
    ],
    practiceGuidance:
      "Select three pieces with contrasting character. Practise each in short sections before joining them; record one run-through per week and compare continuity.",
    mockActivity:
      "Full mock: perform all three pieces in programme order with no stopping, then review continuity and character piece by piece.",
  },
  {
    code: "G1-F2F-P2",
    pathway: "face_to_face",
    section: "performance",
    category: "own_composition",
    statement:
      "A candidate may perform their own composition instead of one listed piece. Duration approximately 1 minute; it must be comparable in technical and musical demand to the listed pieces.",
    pageRef: "p.100",
    isMandatory: false,
    learningObjectives: [
      "Compose or adapt a short piece of about one minute.",
      "Use dynamic contrast and a simple rhythmic feature.",
      "Write in a key that appears in the Grade 1 technical work.",
    ],
    teachingNotes:
      "The syllabus gives suitable features for own compositions: dynamic contrast, simple syncopation or another rhythmic feature, and use of keys listed for Grade 1 technical work. Treat these as guidance, not as a checklist that guarantees acceptance.",
    demoRequirements: [
      "Demonstrate a one-minute sketch that uses dynamic contrast and one rhythmic feature.",
      "Demonstrate how a written sketch becomes a performance-ready piece.",
    ],
    practiceGuidance:
      "Draft eight bars, then extend to about a minute. Rehearse the ending deliberately so the piece finishes cleanly.",
    mockActivity: "Perform the composition once, then again with a different dynamic plan.",
  },
  {
    code: "G1-F2F-T1",
    pathway: "face_to_face",
    section: "technical_work",
    category: "scales",
    statement:
      "Scales from memory, selected by the examiner: F and G major, one octave, hands separately; D and E minor (candidate chooses harmonic, melodic or natural minor); chromatic scale in contrary motion starting on D, hands together; C major contrary motion scale. Minimum crotchet = 70, mf legato.",
    pageRef: "p.100",
    isMandatory: true,
    learningObjectives: [
      "Play F and G major scales one octave, hands separately, at crotchet = 70 or faster.",
      "Play D and E minor scales one octave, hands separately, in the candidate's chosen minor form.",
      "Play a chromatic scale in contrary motion from D, hands together.",
      "Play a C major contrary motion scale, hands together.",
    ],
    teachingNotes:
      "Teach the minor form choice explicitly: the candidate must decide harmonic, melodic or natural before the exam. Keep the same fingering every time so the scale is secure under pressure. Contrary-motion work needs slow, hands-separate preparation first.",
    demoRequirements: [
      "Demonstrate F major hands separately at a slow tempo, then at crotchet = 70.",
      "Demonstrate the thumb-under movement in G major.",
      "Demonstrate D minor in each of the three permitted forms so the student can choose.",
      "Demonstrate the chromatic contrary-motion starting note and hand coordination.",
    ],
    practiceGuidance:
      "Practise one octave ascending and descending with a metronome at 60, then 66, then 70. Alternate the order of keys so the student cannot rely on a fixed sequence.",
    mockActivity:
      "Examiner-style selection: the tutor names four of the required scales at random and the student performs them without warm-up.",
  },
  {
    code: "G1-F2F-T2",
    pathway: "face_to_face",
    section: "technical_work",
    category: "broken_chords",
    statement:
      "Broken chords from memory, selected by the examiner: F and G major and D and E minor, one octave, hands separately. Minimum dotted crotchet = 50, mf legato.",
    pageRef: "p.101",
    isMandatory: true,
    learningObjectives: [
      "Play broken chords in F and G major, one octave, hands separately.",
      "Play broken chords in D and E minor, one octave, hands separately.",
      "Maintain mf legato at dotted crotchet = 50 or faster.",
    ],
    teachingNotes:
      "Broken chords are the Grade 1 introduction to chord shapes in performance. Teach the shape as a hand position rather than three separate notes, and keep the wrist free so the pattern stays even.",
    demoRequirements: [
      "Demonstrate the F major broken-chord shape slowly in the right hand.",
      "Demonstrate even tone across the pattern at dotted crotchet = 50.",
    ],
    practiceGuidance:
      "Practise each chord shape alone, then in the required octave, then hands separately with a metronome. Stop if the wrist stiffens.",
    mockActivity: "Perform all four broken chords in a random order chosen by the tutor.",
  },
  {
    code: "G1-F2F-T3",
    pathway: "face_to_face",
    section: "technical_work",
    category: "exercises",
    statement:
      "Exercises (music may be used): prepare three exercises, one from each group. The candidate plays one first; the examiner then selects one of the remaining two. Group 1 is for tone, balance and voicing; group 2 for coordination; group 3 for finger and wrist strength and flexibility.",
    pageRef: "p.101",
    isMandatory: true,
    learningObjectives: [
      "Prepare one exercise from each of the three groups.",
      "Perform a chosen exercise with the musical focus named for its group.",
      "Perform a second prepared exercise selected by the examiner.",
    ],
    teachingNotes:
      "Because the examiner chooses the second exercise, all three must be performance-ready. Group 1 exercises (1a-1d: Sunny Afternoon, Good Morning, Wanderer, Stepladder) target tone, balance and voicing. Group 2 (2a-2d: Walk and Whistle, Country Estate, Ironing Out, Footsteps) targets coordination. Group 3 (3a-3d: Thoughtful Mood, At the Market, Echo Chamber, Snakes and Ladders) targets finger and wrist strength and flexibility.",
    demoRequirements: [
      "Demonstrate one exercise from each group, naming the musical focus.",
      "Demonstrate the balance or coordination point that the examiner will listen for.",
    ],
    practiceGuidance:
      "Rotate the order of the three prepared exercises in every practice session so none becomes a weak link.",
    mockActivity:
      "Student chooses one exercise, then the tutor selects one of the remaining two, mirroring the exam procedure.",
  },
  {
    code: "G1-F2F-S1",
    pathway: "face_to_face",
    section: "supporting_test",
    category: "supporting_tests",
    statement:
      "Choose and perform two supporting tests from sight reading, aural, improvisation and musical knowledge.",
    pageRef: "p.102",
    isMandatory: true,
    learningObjectives: [
      "Choose two supporting tests that suit the student's strengths.",
      "Prepare both tests to the standard described for Grade 1.",
    ],
    teachingNotes:
      "The choice is strategic as well as musical. Discuss the student's strengths before committing, and rehearse both tests under exam conditions rather than only in isolation.",
    demoRequirements: [
      "Demonstrate what each of the four tests looks and sounds like at Grade 1.",
    ],
    practiceGuidance:
      "Prepare all four lightly for the first month, then commit to two and rehearse them weekly.",
    mockActivity: "Run both chosen tests back to back after the pieces, as in the exam.",
  },
  {
    code: "G1-F2F-S1A",
    pathway: "face_to_face",
    section: "sight_reading",
    category: "sight_reading",
    statement:
      "Sight reading: after 30 seconds' preparation, perform a previously unseen extract at a level lower than the exam being taken.",
    pageRef: "p.102",
    isMandatory: false,
    learningObjectives: [
      "Read an unseen extract after 30 seconds of preparation.",
      "Keep pulse and continuity through mistakes.",
    ],
    teachingNotes:
      "Model the 30-second preparation: scan the key, time signature, rhythm patterns and the last bar before playing. Accuracy of continuity matters more than note-perfect recovery.",
    demoRequirements: [
      "Demonstrate a 30-second preparation routine out loud.",
      "Demonstrate recovering from a wrong note without stopping.",
    ],
    practiceGuidance: "One short unseen extract per day, always with a 30-second timer.",
    mockActivity: "Unseen extract with a 30-second timer and no restart allowed.",
  },
  {
    code: "G1-F2F-S1B",
    pathway: "face_to_face",
    section: "aural",
    category: "aural",
    statement:
      "Aural: answer questions on a single musical example played on the piano by the examiner. Grade 1 parameters: melody only, 4 bars, major key, 2 or 3 time. Tasks include clapping the pulse on the third playing while stressing the strong beat, identifying forte or piano and legato or staccato, identifying whether the last note is higher or lower than the first, and identifying where a change occurs.",
    pageRef: "p.102",
    isMandatory: false,
    learningObjectives: [
      "Clap the pulse of a four-bar major-key melody and stress the strong beat.",
      "Identify forte or piano and legato or staccato.",
      "Compare the last note with the first note as higher or lower.",
      "Locate a rhythmic or pitch change between two playings.",
    ],
    teachingNotes:
      "Use short four-bar major-key melodies in 2 or 3 time. Ask one question at a time and let the student answer before replaying. The strong-beat stress in 2 and 3 is the part students most often miss.",
    demoRequirements: [
      "Demonstrate clapping the pulse with a clear strong beat in 2 and in 3.",
      "Demonstrate forte versus piano and legato versus staccato on the same phrase.",
    ],
    practiceGuidance:
      "Two minutes per session: one pulse task, one dynamics task, one pitch comparison.",
    mockActivity: "Examiner-style aural test using the four Grade 1 task types.",
  },
  {
    code: "G1-F2F-S1C",
    pathway: "face_to_face",
    section: "improvisation",
    category: "improvisation",
    statement:
      "Improvisation: perform an improvisation based on a stimulus chosen from stylistic, motivic or harmonic options. Responses must use both hands.",
    pageRef: "p.102",
    isMandatory: false,
    learningObjectives: [
      "Improvise using both hands from a given stimulus.",
      "Sustain a repeated idea rather than stopping and restarting.",
    ],
    teachingNotes:
      "Start with a two-bar rhythmic or melodic motif and require both hands from the first attempt. Continuity and a clear ending are the first goals; complexity comes later.",
    demoRequirements: [
      "Demonstrate a motivic improvisation with a simple left-hand accompaniment.",
      "Demonstrate how to end an improvisation deliberately.",
    ],
    practiceGuidance: "Three one-minute improvisations per week, each with a different stimulus type.",
    mockActivity: "Tutor gives a stimulus and the student improvises for about one minute.",
  },
  {
    code: "G1-F2F-S1D",
    pathway: "face_to_face",
    section: "musical_knowledge",
    category: "musical_knowledge",
    statement:
      "Musical knowledge: answer questions assessing understanding of the pieces performed and knowledge of notation, based on the candidate's chosen pieces.",
    pageRef: "p.102",
    isMandatory: false,
    learningObjectives: [
      "Explain the key, time signature and structure of each chosen piece.",
      "Identify notational features in the student's own score.",
    ],
    teachingNotes:
      "Base every question on the student's own programme. Ask 'show me' questions at the score as well as spoken questions.",
    demoRequirements: [
      "Demonstrate finding the key and time signature in the student's score.",
      "Demonstrate pointing to a dynamic marking and explaining what it asks for.",
    ],
    practiceGuidance: "Two score-based questions after each practice run-through.",
    mockActivity: "Five questions drawn from the student's three chosen pieces.",
  },
  {
    code: "G1-DTW-P1",
    pathway: "digital_technical_work",
    section: "performance",
    category: "repertoire",
    statement:
      "Digital technical work pathway: perform three pieces from the repertoire list. Pieces are worth 22 marks each.",
    pageRef: "p.20",
    isMandatory: true,
    learningObjectives: [
      "Perform three pieces from the Grade 1 repertoire list as a recorded programme.",
      "Present the pieces in the order listed on the upload form.",
    ],
    teachingNotes:
      "The recording is a single continuous submission, so continuity between pieces matters. Check the upload order before recording.",
    demoRequirements: ["Demonstrate a complete three-piece run-through without stopping."],
    practiceGuidance: "Rehearse the full programme weekly under recording conditions.",
    mockActivity: "Recorded three-piece programme reviewed against the Grade 1 criteria.",
  },
  {
    code: "G1-DTW-T1",
    pathway: "digital_technical_work",
    section: "technical_work",
    category: "scales_and_broken_chords",
    statement:
      "Digital technical work pathway: prepare either Set A or Set B of scales and broken chords, from memory, and perform all requirements in the chosen set. Set A: F major right hand, E minor left hand, chromatic contrary motion from D hands together, G major broken chords left hand, D minor broken chords right hand. Set B: G major left hand, D minor right hand, C major contrary motion hands together, F major broken chords right hand, E minor broken chords left hand. Scales minimum crotchet = 70; broken chords minimum dotted crotchet = 50.",
    pageRef: "p.31",
    isMandatory: true,
    learningObjectives: [
      "Choose Set A or Set B and prepare every item in it.",
      "Perform the set from memory as one complete unit.",
    ],
    teachingNotes:
      "Only one set is required, but every item in that set is examined. Choose the set that matches the student's stronger hand, then confirm the choice early so practice time is not split.",
    demoRequirements: [
      "Demonstrate both sets once so the student can make an informed choice.",
      "Demonstrate the chromatic contrary-motion item in the chosen set.",
    ],
    practiceGuidance: "Practise the chosen set in order, then in reverse order, then in random order.",
    mockActivity: "Perform the whole chosen set once, without stopping, as one unit.",
  },
  {
    code: "G1-DTW-T2",
    pathway: "digital_technical_work",
    section: "technical_work",
    category: "exercises",
    statement:
      "Digital technical work pathway: choose and perform two exercises from different groups (group 1 tone, balance and voicing; group 2 coordination; group 3 finger and wrist strength and flexibility). Music may be used.",
    pageRef: "p.32",
    isMandatory: true,
    learningObjectives: [
      "Prepare exercises from at least two groups.",
      "Perform two exercises from different groups in the recording.",
    ],
    teachingNotes:
      "The digital pathway asks for two exercises from different groups, not one from each of the three as in the face-to-face exam. Record the two chosen exercises as part of the technical work unit.",
    demoRequirements: ["Demonstrate one exercise from each group and name its focus."],
    practiceGuidance: "Prepare three exercises across two groups so there is a fallback if one stalls.",
    mockActivity: "Perform the two chosen exercises immediately after the scale set.",
  },
  {
    code: "G1-RO-P1",
    pathway: "digital_repertoire_only",
    section: "performance",
    category: "repertoire",
    statement:
      "Repertoire-only pathway: perform four pieces from the current Piano repertoire list. At Initial to Grade 3, choose four pieces from a single list; one may be a duet; an own composition may replace one listed piece. Each piece is worth 25 marks.",
    pageRef: "p.57, p.59",
    isMandatory: true,
    learningObjectives: [
      "Choose four pieces from a single Grade 1 list.",
      "Include no more than one duet.",
      "Sustain a four-piece programme with contrast and continuity.",
    ],
    teachingNotes:
      "Four pieces is a stamina task as much as a repertoire task. Plan the programme order deliberately and rehearse the whole set before recording.",
    demoRequirements: ["Demonstrate programme planning with a four-piece order and contrast map."],
    practiceGuidance: "Run two pieces per session, then a full four-piece run weekly.",
    mockActivity: "Recorded four-piece programme reviewed against the repertoire-only criteria.",
  },
  {
    code: "G1-RO-P2",
    pathway: "digital_repertoire_only",
    section: "performance",
    category: "performance_conventions",
    statement:
      "Repertoire-only pathway performance conventions: prepare all pieces in full unless the repertoire list states otherwise; observe repeats of a few bars but not longer repeats unless stated; observe all da capo and dal segno instructions; cadenzas are not required unless stated; observe tempo and performance markings; ornamentation is encouraged, particularly at Grades 6-8; metronome marks are a guide; memory is optional and not rewarded; metronomes and other timekeeping aids are not allowed.",
    pageRef: "p.59",
    isMandatory: true,
    learningObjectives: [
      "Apply the listed performance conventions to each chosen piece.",
      "Decide deliberately about repeats, ornaments and memory.",
    ],
    teachingNotes:
      "These conventions decide marks before any notes are played. Check each piece against the list during preparation, and note the decision on the student's programme sheet.",
    demoRequirements: [
      "Demonstrate how to identify a repeat that should be observed in a score.",
      "Demonstrate an ornament in context and its unornamented alternative.",
    ],
    practiceGuidance: "Annotate each score with repeat, da capo and ornament decisions before the next run-through.",
    mockActivity: "Run the programme with all conventions applied exactly as they will be recorded.",
  },
];

export type RepertoireSeed = {
  entryNumber: number;
  composer: string;
  title: string;
  arranger?: string;
  sourceBook: string;
  publisherCode: string;
  pageRef: string;
  isDuet?: boolean;
};

/** Grade 1 list, transcribed from the August 2026 repertoire list, pages 6-8. */
export const PIANO_GRADE_1_REPERTOIRE: RepertoireSeed[] = [
  { entryNumber: 1, composer: "Barbara Arens", title: "Grumpy Gorilla", sourceBook: "Piano Exam Pieces Plus Exercises from 2023: Grade 1 (both editions)", publisherCode: "TCL031914 / TCL032003", pageRef: "p.6" },
  { entryNumber: 2, composer: "Barbara Arens", title: "Hug a Pug", sourceBook: "Piano Exam Pieces Plus Exercises from 2023: Grade 1 (both editions)", publisherCode: "TCL031914 / TCL032003", pageRef: "p.6" },
  { entryNumber: 3, composer: "Mike Batt", title: "Nine Million Bicycles (Katie Melua)", arranger: "Amit Anand", sourceBook: "Piano Exam Pieces Plus Exercises from 2023: Grade 1 | Extended Edition", publisherCode: "TCL032003", pageRef: "p.6" },
  { entryNumber: 4, composer: "Ludwig van Beethoven", title: "Russian Folk Song (no. 3 from 10 National Airs with Variations, op. 107)", sourceBook: "Piano Piccolo", publisherCode: "Schott ED22601", pageRef: "p.6" },
  { entryNumber: 5, composer: "Melody Bober", title: "Stealth Mode", sourceBook: "Piano Exam Pieces Plus Exercises from 2021: Grade 1 (both editions)", publisherCode: "TCL020246 / TCL020529", pageRef: "p.6" },
  { entryNumber: 6, composer: "Mélanie Bonis", title: "Le petit mendiant (The Little Beggar) (from Album pour les tout-petits, op. 103)", sourceBook: "Piano Exam Pieces Plus Exercises from 2023: Grade 1 | Extended Edition or Single Edition", publisherCode: "TCL032003 / Single TCL032959e", pageRef: "p.6" },
  { entryNumber: 7, composer: "Kay Charlton", title: "Walking (and Talking)", sourceBook: "Piano Exam Pieces Plus Exercises from 2021: Grade 1 | Extended Edition or Single Edition", publisherCode: "TCL020529 / Single TCL2363018e", pageRef: "p.6" },
  { entryNumber: 8, composer: "Jeremiah Clarke", title: "King William's March", sourceBook: "Piano Exam Pieces Plus Exercises from 2021: Grade 1 (both editions) or Single Edition", publisherCode: "TCL020246 / TCL020529 / Single TCL2363011e", pageRef: "p.6" },
  { entryNumber: 9, composer: "Sam Cleaver", title: "Railbird Rag", sourceBook: "Piano Exam Pieces Plus Exercises from 2023: Grade 1 (both editions) or Single Edition", publisherCode: "TCL031914 / TCL032003 / Single TCL032928e", pageRef: "p.6" },
  { entryNumber: 10, composer: "Jaap Cramer", title: "Exclamation Mark (!)", sourceBook: "Mosaic vol 1", publisherCode: "Musica Ferrum 9790708147466", pageRef: "p.6" },
  { entryNumber: 11, composer: "Ben Crosland", title: "Go to Sleep", sourceBook: "Mosaic vol 1", publisherCode: "Musica Ferrum 9790708147466", pageRef: "p.6" },
  { entryNumber: 12, composer: "Ben Crosland", title: "Hand in Hand", sourceBook: "Piano Exam Pieces Plus Exercises from 2021: Grade 1 | Extended Edition", publisherCode: "TCL020529", pageRef: "p.6" },
  { entryNumber: 13, composer: "Anton Diabelli", title: "Bagatelle", sourceBook: "Piano Exam Pieces Plus Exercises from 2021: Grade 1 | Extended Edition or Single Edition", publisherCode: "TCL020529 / Single TCL2363017e", pageRef: "p.6" },
  { entryNumber: 14, composer: "José Fernández Diaz", title: "Guajira Guantanamera", arranger: "Alex Wilson", sourceBook: "Piano Exam Pieces Plus Exercises from 2023: Grade 1 (both editions)", publisherCode: "TCL031914 / TCL032003", pageRef: "p.6" },
  { entryNumber: 15, composer: "Sia Furler, David Guetta, Giorgio Tuinfort & Nick van de Wall", title: "Titanium (David Guetta ft. Sia)", arranger: "Chris Hussey", sourceBook: "Piano Exam Pieces Plus Exercises from 2023: Grade 1 (both editions)", publisherCode: "TCL031914 / TCL032003", pageRef: "p.7" },
  { entryNumber: 16, composer: "Elisabetta de Gambarini", title: "Minuet (2nd movt from Sonata in D minor, op. 1 no. 6)", sourceBook: "Piano Exam Pieces Plus Exercises from 2023: Grade 1 | Extended Edition or Single Edition", publisherCode: "TCL032003 / Single TCL032942e", pageRef: "p.7" },
  { entryNumber: 17, composer: "Janina Garścia", title: "Chris's Song (from Very Easy Piano Pieces for Children, op. 3)", sourceBook: "Piano Exam Pieces Plus Exercises from 2023: Grade 1 (both editions)", publisherCode: "TCL031914 / TCL032003", pageRef: "p.7" },
  { entryNumber: 18, composer: "Tom Gerou", title: "The Furless Sphynx (without optional accomp)", sourceBook: "The Best of Tom Gerou book 2", publisherCode: "Alfred 47358", pageRef: "p.7" },
  { entryNumber: 19, composer: "Alexander Goedicke", title: "Dance", sourceBook: "Raise the Bar Piano: Initial-Grade 2", publisherCode: "TCL015372", pageRef: "p.7" },
  { entryNumber: 20, composer: "Florence Ada Goodrich", title: "Water Sprite", sourceBook: "Piano Exam Pieces Plus Exercises from 2023: Grade 1 (both editions) or Single Edition", publisherCode: "TCL031914 / TCL032003 / Single TCL032904e", pageRef: "p.7" },
  { entryNumber: 21, composer: "Joyce Grill", title: "I'm Happy", sourceBook: "Piano Exam Pieces Plus Exercises from 2021: Grade 1 | Extended Edition", publisherCode: "TCL020529", pageRef: "p.7" },
  { entryNumber: 22, composer: "Uli Gruber", title: "Jodler (Yodeler)", sourceBook: "Piano Exam Pieces Plus Exercises from 2021: Grade 1 | Extended Edition", publisherCode: "TCL020529", pageRef: "p.7" },
  { entryNumber: 23, composer: "Pauline Hall & Paul Drayton", title: "The Very Vicious Velociraptor", sourceBook: "Piano Exam Pieces Plus Exercises from 2021: Grade 1 (both editions)", publisherCode: "TCL020246 / TCL020529", pageRef: "p.7" },
  { entryNumber: 24, composer: "George Frideric Handel", title: "Passepied in C, HWV 559", sourceBook: "Piano Exam Pieces Plus Exercises from 2021: Grade 1 (both editions) or Single Edition", publisherCode: "TCL020246 / TCL020529 / Single TCL2363012e", pageRef: "p.7" },
  { entryNumber: 25, composer: "Philip Hawthorn & Anya Suschitzky", title: "Space Walk Rag", sourceBook: "Piano Exam Pieces Plus Exercises from 2021: Grade 1 (both editions)", publisherCode: "TCL020246 / TCL020529", pageRef: "p.7" },
  { entryNumber: 26, composer: "Billie Holiday & Arthur Herzog Jr.", title: "God Bless the Child (Billie Holiday)", arranger: "Andrea Vicari", sourceBook: "Piano Exam Pieces Plus Exercises from 2023: Grade 1 (both editions)", publisherCode: "TCL031914 / TCL032003", pageRef: "p.7" },
  { entryNumber: 27, composer: "Dulcie Holland", title: "Donkey Trot", sourceBook: "Piano Exam Pieces Plus Exercises from 2021: Grade 1 (both editions)", publisherCode: "TCL020246 / TCL020529", pageRef: "p.7" },
  { entryNumber: 28, composer: "James Horner", title: "My Heart Will Go On (from Titanic) (Celine Dion)", arranger: "Mari Sainio", sourceBook: "Piano Exam Pieces Plus Exercises from 2023: Grade 1 | Extended Edition", publisherCode: "TCL032003", pageRef: "p.7" },
  { entryNumber: 29, composer: "Emil Hradecký", title: "Waltz", sourceBook: "Two-Part Piano Miniatures on One Page", publisherCode: "Bärenreiter Praha H8034", pageRef: "p.7" },
  { entryNumber: 30, composer: "Bryan Kelly", title: "On the March", sourceBook: "Play the Piano book 1", publisherCode: "Clifton C123", pageRef: "p.7" },
  { entryNumber: 31, composer: "Barbara Kirkby-Mason", title: "Mango Walk (duet)", sourceBook: "Piano Exam Pieces Plus Exercises from 2021: Grade 1 | Extended Edition", publisherCode: "TCL020529", pageRef: "p.7", isDuet: true },
  { entryNumber: 32, composer: "Félix le Couppey", title: "Mélodie (from ABC du piano)", sourceBook: "Raise the Bar Piano: Initial-Grade 2 or Single Edition", publisherCode: "TCL015372 / Single TCL2363010e", pageRef: "p.8" },
  { entryNumber: 33, composer: "Zhenyan Li", title: "A Peculiar Party", sourceBook: "Piano Exam Pieces Plus Exercises from 2023: Grade 1 (both editions) or Single Edition", publisherCode: "TCL031914 / TCL032003 / Single TCL032911e", pageRef: "p.8" },
  { entryNumber: 34, composer: "Akira Miyoshi", title: "Waltz", sourceBook: "Piano Exam Pieces Plus Exercises from 2023: Grade 1 | Extended Edition", publisherCode: "TCL032003", pageRef: "p.8" },
  { entryNumber: 35, composer: "Ray Moore", title: "The Music Box", sourceBook: "Piano Exam Pieces Plus Exercises from 2023: Grade 1 (both editions)", publisherCode: "TCL031914 / TCL032003", pageRef: "p.8" },
  { entryNumber: 36, composer: "August Eberhard Müller", title: "Andantino - Handstuck no. 5 (from Instructive Pieces for Piano)", sourceBook: "Piano Piccolo", publisherCode: "Schott ED22601", pageRef: "p.8" },
  { entryNumber: 37, composer: "Christoph Nichelmann", title: "Minuet no. 3 (from 6 Minuets)", sourceBook: "Piano Exam Pieces Plus Exercises from 2023: Grade 1 | Extended Edition or Single Edition", publisherCode: "TCL032003 / Single TCL032935e", pageRef: "p.8" },
  { entryNumber: 38, composer: "Christopher Norton", title: "Walking Together", sourceBook: "Piano Exam Pieces Plus Exercises from 2021: Grade 1 (both editions)", publisherCode: "TCL020246 / TCL020529", pageRef: "p.8" },
  { entryNumber: 39, composer: "Lajos Papp", title: "Once Upon a Time...", sourceBook: "The Golden Key", publisherCode: "EMB Z.14564", pageRef: "p.8" },
  { entryNumber: 40, composer: "Matthew Pittarello", title: "Viking Village", sourceBook: "Piano Exam Pieces Plus Exercises from 2021: Grade 1 (both editions) or Single Edition", publisherCode: "TCL020246 / TCL020529 / Single TCL2363015e", pageRef: "p.8" },
  { entryNumber: 41, composer: "Victoria Proudler", title: "Toccatina", sourceBook: "Piano Exam Pieces Plus Exercises from 2023: Grade 1 | Extended Edition", publisherCode: "TCL032003", pageRef: "p.8" },
  { entryNumber: 42, composer: "Alexander Reinagle", title: "Minuet (no. 10 from 24 Short and Easy Pieces, op. 1)", sourceBook: "Piano Exam Pieces Plus Exercises from 2021: Grade 1 | Extended Edition or Single Edition", publisherCode: "TCL020529 / Single TCL2363016e", pageRef: "p.8" },
  { entryNumber: 43, composer: "Ben & Max Ringham", title: "103 East 86th Street (from She Stoops to Conquer)", sourceBook: "Piano Exam Pieces Plus Exercises from 2023: Grade 1 (both editions)", publisherCode: "TCL031914 / TCL032003", pageRef: "p.8" },
  { entryNumber: 44, composer: "Richard Rodgers", title: "Do-Re-Mi (from The Sound of Music)", arranger: "Alastair Gavin", sourceBook: "Single Edition", publisherCode: "TCL205401e", pageRef: "p.8" },
  { entryNumber: 45, composer: "Johann Hermann Schein", title: "Allemande", arranger: "Keith Snell", sourceBook: "Piano Exam Pieces Plus Exercises from 2021: Grade 1 | Extended Edition", publisherCode: "TCL020529", pageRef: "p.8" },
  { entryNumber: 46, composer: "Kirsten Strecke", title: "The Enchanted Garden", sourceBook: "Piano Exam Pieces Plus Exercises from 2021: Grade 1 | Extended Edition", publisherCode: "TCL020529", pageRef: "p.8" },
  { entryNumber: 47, composer: "Mark Tanner", title: "The Croc that Swallowed a Clock", sourceBook: "Piano Exam Pieces Plus Exercises from 2021: Grade 1 (both editions)", publisherCode: "TCL020246 / TCL020529", pageRef: "p.8" },
  { entryNumber: 48, composer: "Anne Terzibaschitsch", title: "Easy Going (duet)", sourceBook: "Piano Dreams: duet book 1", publisherCode: "TCL015358", pageRef: "p.8", isDuet: true },
];
