/**
 * Generates an original course study book as a real PDF.
 *
 * Input is limited to verified syllabus requirements (with page references) and
 * platform-authored teaching notes. No official Trinity prose, exercise or
 * repertoire is reproduced, and every page states that the edition is
 * platform-original and unofficial.
 */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export type TextbookRequirement = {
  code: string;
  section: string;
  statement: string;
  pageRef: string | null;
};

export type TextbookInput = {
  courseTitle: string;
  qualification: string;
  instrument: string;
  level: string;
  pathway: string;
  edition: string;
  sourceLabel: string;
  requirements: TextbookRequirement[];
  sections: Array<{ heading: string; body: string[] }>;
};

const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = 56;
const INK = rgb(0.07, 0.09, 0.1);
const MUTED = rgb(0.42, 0.42, 0.39);
const RULE = rgb(0.85, 0.81, 0.74);

function wrap(text: string, width: number, font: { widthOfTextAtSize: (t: string, s: number) => number }, size: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) > width && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function buildTextbookPdf(input: TextbookInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${input.courseTitle} - study book`);
  pdf.setSubject("Unofficial study resource aligned to verified syllabus requirements");
  pdf.setCreator("Cadence Academy textbook builder");
  pdf.setProducer(`Edition ${input.edition}`);

  const regular = await pdf.embedFont(StandardFonts.TimesRoman);
  const bold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const italic = await pdf.embedFont(StandardFonts.TimesRomanItalic);

  let page = pdf.addPage([PAGE.width, PAGE.height]);
  let cursor = PAGE.height - MARGIN;

  const newPage = () => {
    page = pdf.addPage([PAGE.width, PAGE.height]);
    cursor = PAGE.height - MARGIN;
  };

  const ensure = (needed: number) => {
    if (cursor - needed < MARGIN + 30) newPage();
  };

  const text = (
    value: string,
    options: { size?: number; font?: typeof regular; color?: typeof INK; gap?: number; indent?: number } = {},
  ) => {
    const size = options.size ?? 11;
    const font = options.font ?? regular;
    const indent = options.indent ?? 0;
    const lines = wrap(value, PAGE.width - MARGIN * 2 - indent, font, size);
    for (const line of lines) {
      ensure(size + 6);
      page.drawText(line, {
        x: MARGIN + indent,
        y: cursor,
        size,
        font,
        color: options.color ?? INK,
      });
      cursor -= size + 4;
    }
    cursor -= options.gap ?? 6;
  };

  // Cover
  text(input.qualification.toUpperCase(), { size: 10, font: bold, color: MUTED, gap: 4 });
  text(input.courseTitle, { size: 26, font: bold, gap: 6 });
  text(`${input.instrument} · ${input.level} · ${input.pathway}`, { size: 12, font: italic, color: MUTED, gap: 18 });
  text(`Study book edition ${input.edition}`, { size: 11, font: bold, gap: 4 });
  text(input.sourceLabel, { size: 9.5, color: MUTED, gap: 18 });
  text(
    "This book is an independent study resource. It is not published, endorsed or examined by Trinity College London. " +
      "Requirements are transcribed from the official syllabus named above and each one cites its page. Teaching notes and " +
      "exercises are original to this platform. No official Trinity exercise, repertoire or textbook text is reproduced.",
    { size: 9.5, color: MUTED, gap: 12 },
  );

  text("Contents", { size: 16, font: bold, gap: 8 });
  input.sections.forEach((section, index) => text(`${index + 1}. ${section.heading}`, { size: 11, gap: 2 }));
  text(`Verified requirement appendix (${input.requirements.length} entries)`, { size: 11, gap: 10 });

  input.sections.forEach((section, index) => {
    newPage();
    text(`${index + 1}. ${section.heading}`, { size: 19, font: bold, gap: 10 });
    for (const paragraph of section.body) {
      text(paragraph, { size: 11, gap: 8 });
    }
  });

  newPage();
  text("Appendix: verified requirements", { size: 17, font: bold, gap: 8 });
  text(
    "Transcribed from the official syllabus. The page reference is the source of truth if this book and the syllabus differ.",
    { size: 9.5, color: MUTED, gap: 12 },
  );
  for (const requirement of input.requirements) {
    ensure(46);
    text(`${requirement.code} · ${requirement.section.replace(/_/g, " ")}${requirement.pageRef ? ` · p.${requirement.pageRef}` : ""}`, {
      size: 9.5,
      font: bold,
      color: MUTED,
      gap: 2,
    });
    text(requirement.statement, { size: 10.5, gap: 10 });
  }

  // Page numbers and footer
  const pages = pdf.getPages();
  pages.forEach((current, index) => {
    current.drawLine({
      start: { x: MARGIN, y: MARGIN + 18 },
      end: { x: PAGE.width - MARGIN, y: MARGIN + 18 },
      thickness: 0.5,
      color: RULE,
    });
    current.drawText(`${index + 1} / ${pages.length}`, {
      x: PAGE.width - MARGIN - 34,
      y: MARGIN,
      size: 8.5,
      font: regular,
      color: MUTED,
    });
    current.drawText("Unofficial study resource - not a Trinity publication", {
      x: MARGIN,
      y: MARGIN,
      size: 8.5,
      font: italic,
      color: MUTED,
    });
  });

  return pdf.save();
}
