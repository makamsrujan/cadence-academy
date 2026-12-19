# Syllabus intelligence

The engine exists to answer one question honestly for every course: *what does the official
syllabus require, where is that written down, and have we built teaching content that covers
it?* Everything else in this document serves that.

## Data model

```
qualification_families ─┬─ instruments
                        ├─ levels
                        ├─ exam_pathways
                        └─ syllabus_documents ─┬─ syllabus_requirements ─┬─ lesson_requirement_coverage
                                               │                          └─ repertoire_entries
                                               └─ syllabus_revisions
courses ─> modules ─> lessons
resources ─> resource_links (course | module | lesson | requirement)
```

Key fields that carry the integrity guarantees:

| Table | Field | Why it exists |
| --- | --- | --- |
| `syllabus_documents` | `verification`, `effective_from/until`, `page_count`, `checksum`, `supersedes_document_id` | A pointer to an official publication, with enough metadata to know which edition it is and whether it is current. |
| `syllabus_requirements` | `page_ref`, `category`, `is_official`, `review_status` | Every statement is traceable to a page; platform teaching material can be recorded without being mistaken for an official requirement. |
| `repertoire_entries` | `entry_number`, `list_label`, `is_duet`, `rights_status`, `source_book`, `publisher_code` | Repertoire rules (single list, duet limits, own composition) can be checked mechanically. No score is stored. |
| `syllabus_revisions` | `diff`, `affected_requirement_ids`, `status`, `applied_at` | A change is proposed with a computed diff, approved by a human, and applied by opening a new edition. |

## Workflow

1. **Record the source.** An administrator or the AI Curriculum Researcher creates a document
   record: title, https source URL, edition, version label, page count, validity window.
   It starts `unverified`.
2. **Verify the source.** A human with `syllabus:approve` confirms it against the live
   official site. Family-wide documents (for example one strings syllabus) may omit an
   instrument; that is reported as a warning, not an error.
3. **Transcribe requirements.** Bulk import accepts a JSON array and stores rows as
   `unreviewed`, `is_official = true`, with a page reference. Re-importing the same code
   updates the row rather than duplicating it.
4. **Educator review.** A reviewer with `syllabus:review` marks each requirement
   `educator_approved` or `flagged` (flagging requires a reason).
5. **Generate structure.** `buildCourseOutline` groups verified requirements by section into
   modules and one draft lesson per requirement. It refuses to run when the document is not
   verified or no requirement applies to the chosen pathway. It never writes content.
6. **Produce and publish.** Lessons move `draft → in_review → approved → published`. Coverage
   counts a requirement only when a **published** lesson maps it with `full` coverage, and a
   course additionally needs a verified document, so "syllabus complete" cannot be reached by
   planning alone.
7. **Handle updates.** A detected amendment becomes a `syllabus_revisions` row with a diff of
   added/removed/changed requirements and the ids of affected requirements. Approval opens a
   successor document: the old edition is preserved, the new one starts unverified, and its
   requirements must be imported and reviewed again.

## Validation

`src/lib/syllabus/validate.ts` runs on the whole dataset and is used by `npm run db:verify`,
the admin production dashboard and `GET /api/agent/quality-report`. It detects:

- requirements on unverified or missing documents, and expired editions;
- duplicate requirement codes per document and grade;
- family, instrument, level and pathway mismatches;
- lessons mapping requirements from another grade or pathway;
- published lessons teaching another family's requirements (Rock & Pop inside Classical, etc.);
- published courses without a verified syllabus, or linked to another instrument's document;
- repertoire entries attached to the wrong grade or marked unavailable;
- published resources without a licence, or pointing at restricted Trinity download URLs;
- published mocks with no course scope.

`src/lib/syllabus/diff.ts` compares requirement snapshots by code, treating whitespace-only
changes as unchanged, and maps removed/changed codes back to the lessons that must be
re-reviewed.

## Reference course: Classical & Jazz Piano, Grade 1

Built by `npm run db:seed-reference` from
`src/lib/catalogue/piano-grade-1.ts`:

| Source | Edition | Pages used |
| --- | --- | --- |
| Piano syllabus (resource id 9079) | 2023, online edition February 2026 | 31-32, 57-59, 100-102 |
| Piano repertoire list (resource id 10125) | August 2026 update | 6-8 |

- 15 requirements across three exam pathways: face-to-face, digital technical work, digital
  repertoire-only.
- 48 Grade 1 repertoire entries with composer, arranger, book and publisher code.
- 10 draft lessons in the face-to-face course (one per applicable requirement).
- One unofficial mock blueprint with the official mark structure (66/14/20) and explicit
  "not a Trinity examination" wording.
- One original practice-plan resource, marked `in_review`, no third-party content.

Nothing in the reference course is published. Requirements are `unreviewed` until a music
educator approves them, and lessons have no produced video, notes or exercises yet. That
distinction is deliberate: the architecture is verified, the teaching product is not built.

## Agent integration

| Scope | Endpoint | Capability |
| --- | --- | --- |
| `coverage:read` | `GET /api/agent/coverage` | Coverage and missing requirements per course |
| `syllabus:propose` | `POST /api/agent/syllabus-sources` | Propose a source record (always unverified) |
| `syllabus:propose` | `POST /api/agent/requirement-proposals` | Propose a requirement set (creates a revision with a diff, never applies it) |
| `quality:read` | `GET /api/agent/quality-report` | Structural findings and production totals |
| `curriculum:propose` | `POST /api/agent/curriculum-proposals` | Propose curriculum structure |
| `content:submit` | `POST /api/agent/content-submissions` | Submit draft lessons and assets |
| `support:read` | `GET /api/agent/support` | Minimal subscription state for a named account |
| `metrics:read` | `GET /api/agent/metrics` | Aggregated, non-identifying metrics |

No scope can publish, approve, verify, delete or read student recordings, certificates or
payment credentials. Keys are stored hashed, rate-limited per key, and every request is
audited with the key id and agent name.
