# Study-plan import

The saved-page, capture and Peppi readers return one neutral plan, and the Sisu plan PDF returns positioned rows that the resolve step matches before placement.

## The neutral plan and the format registry

### The neutral plan

`web/src/features/imports/plan.ts` holds the neutral plan and the profile steps.

- `ExtractedCourse` and `ExtractedModule` carry only the name, code, nesting, completion mark and exact module version that a file shows.
- `ImportedCourse` adds the canonical `groupId` that the resolve step sets.
- `ImportedModule` adds its `groupId` and `versionId`.

`ExtractedPlan` and `ImportedPlan` hold the programmes in file order.

`ImportIssue` and `ImportIssueCandidate` hold the transient omissions.

`validateImportedPlan` is the untrusted stored-value boundary. It raises `Invalid plan file` when two top-level programmes carry the same non-null identity, discards an unknown field and accepts a repeated course occurrence.

`ExtractedPdfRows` in `pdfPlan.ts` holds the print's positioned rows `{ rows: readonly SisuPdfRow[] }`.

`prepareImportedProfile(plan, name, language)` builds the profile that one import creates. The profile holds:

- one ordered distinct selected identity per resolved course
- a completion for every identity a course captured as completed
- one exact version pair per resolved module
- the top-level programme identities in plan order
- one independent copy of the hierarchy in `pendingPlanImport`

Two different exact ids for one group raise `The plan selects two versions of a module`.

`pendingImportBlocked(state)` answers whether a waiting plan sits beside saved structure edits.

`pendingImportModuleIds(plan)` returns every resolved module identity for the pending reads.

### The format registry

`web/src/features/imports/formats.ts` is the one format registry. `IMPORT_FORMATS` holds one record per format id: `sisu_page`, `sisu_pdf`, `sisu_capture`, `peppi_page` and `peppi_capture`.

Each record carries its accepted suffixes and media types, its capture type, its reader, its label and help keys and its guide anchor.

A file format's `read` returns an `ExtractedPlan` or the PDF's `ExtractedPdfRows`. A capture format's `read` returns an `ExtractedPlan`.

`formatsForStudyPlan(ids)` returns the configured formats in registry order and rejects an unknown id. `scriptForStudyPlan(id)` returns the configured script for a served id, rejects an unknown id and returns null for a null id.

`readImportFile(file, formats, signal, site)` returns a `BrowserImport`, `ExtractedPlan` or `ExtractedPdfRows`. It reads a file in this order:

1. It matches a configured file format by its suffix or media type.
2. It resolves a configured capture by its `type`.
3. It falls back to the own `course-explorer/profile/4` and `course-explorer/state/4` files, refusing one whose `site` differs from the current site.

A profile or state file of an earlier format is refused with the import-format refusal and no conversion. A plan link of an earlier version is refused with no conversion.

Any file that no configured format recognizes raises `This file is not one of this site's import formats. Use a file type listed in the import area.`

## The Sisu readers

### The markup reader

`web/src/features/imports/sisu.ts` holds the Sisu markup readers, `readSisuPage`, `readSisuCapture` and the refusal constant `SISU_PAGE_REFUSAL`.

The markup is parsed with `DOMParser` as data and is never inserted into the document or evaluated.

The reader takes Sisu's newer Structure of studies page, whose modules carry the `[data-cy="plan-structure-module"]` markup, when that markup is present. Otherwise it takes Sisu's older `plan-module` plan page, choosing by the markup it finds.

The older `plan-module` reader walks the `plan-module` elements of Sisu's older plan page. From each element it reads:

- its own `.status [id]`, with its `-statuscell` suffix stripped into `sourceVersionId`
- its own `[ng-bind=":: $ctrl.module.code"]`
- its own `[data-cy="plan-module-name"]`
- its own `plan-module` and `course-unit-box` children in document order

A course carries `.courseunit-code`, the `.title-box` text without the code and an `app-course-unit-attainment-notification` completion marker.

A top-level header with no graduation flag, no grouping title and no module information control is the education container. Its direct degree rows become the programmes.

The newer reader for Sisu's Structure of studies page walks the `[data-cy="plan-structure-module"]` elements. From each element it reads:

- its own expandable toggle id, without its `mod:` prefix, into `sourceVersionId`
- its own `.expandable__title__sub-title p` code and `.expandable__title__text` name
- its own structure modules and course units in document order

A course carries the code before the `|` in `.study-content-header span span`, the `.study-header` text without its trailing credit extent and the header's `attained` class as its completion marker.

A module and a course name lose their trailing credit extent, such as `(5 op)` or `(väh. 30 op)`.

### Reading a Sisu page and capture

`readSisuPage` requires at least one top-level plan module in either structure and no collapsed module. A collapsed module is `plan-module .collapse[aria-expanded="false"]` or `[data-cy="plan-structure-module"] [data-cy="expandable-toggle"][aria-expanded="false"]`.

The reader joins the top-level modules' `outerHTML` and passes it to the markup reader.

A missing plan, a collapsed module or unreadable markup raises `SISU_PAGE_REFUSAL`.

`readSisuCapture(record)` receives the record the dispatch parsed. It requires the exact `course-explorer/sisu/1` type and a non-empty `markup` string and reads no lookup map.

## The Peppi readers

### The Peppi markup reader

`web/src/features/imports/peppi.ts` holds the shared markup reader, `readPeppiPage`, `readPeppiCapture` and the refusal constant `PEPPI_PAGE_REFUSAL`.

The programme heading splits at its first comma into the programme code and name. A heading without a comma carries the programme code alone and uses the code as its name.

Inside `#structure`, the reader classifies each container or row by the modal its button opens.

- A learning-unit container whose own `h4.study-header` button opens `openLearningUnitInfoModal('STUDY_MODULE', ...)` is a module. Its name is its own `.lu-name` text.
- Its children are its own `tr.lu-container` course rows and its directly contained module containers.
- A row whose own button opens `openLearningUnitInfoModal('COURSE_UNIT', ...)` is a course. It has its own `.lu-name` name and its `.status-badge.status-completed` completion.
- A container or row with another modal type is display-only and contributes nothing.

The container is either a `section` or an `article` element.

### Reading a Peppi page and capture

`readPeppiPage` requires `#header-row-div h2` and `#structure`. A missing element or unreadable markup raises `PEPPI_PAGE_REFUSAL`.

`readPeppiCapture(record)` receives the record the dispatch parsed. It requires the exact `course-explorer/peppi-hops/1` type, a non-empty programme string and a non-empty `markup` string. It lets a parser refusal through unchanged.

## The PDF reader and extractor

### The decoder

`web/src/features/imports/pdf.ts` is the PDF.js decoder. The module imports PDF.js and its same-version worker with the app bundle.

`readSisuPdf(file, signal)` decodes a PDF only when the import reads one. It reads the file's array buffer once and the text layer of every page once, and it never renders a page and never reads annotations, scripts, attachments or metadata.

A decoder failure raises `Invalid Sisu PDF plan`.

### The row extractor

`web/src/features/imports/pdfRows.ts` is the pure extractor.

`extractSisuPdfRows(pages)` reads the rows with these rules:

- It keeps body text of at most 9 points.
- It groups items by page and a 2-point baseline bucket.
- It splits the left name and code column at x 200.
- It merges runs with a geometric word gap of a fifth of the greater text height.
- It merges continuation rows across wrapped lines and page breaks.
- It normalizes ligatures and whitespace.

### The positioned plan

`web/src/features/imports/pdfPlan.ts` supplies the Sisu plan print's positioned rows. `ExtractedPdfRows` holds the rows as `{ rows: readonly SisuPdfRow[] }`, and `readSisuPdfPlan` awaits the decoder and returns them after the abort check.

`readSisuPdfPlan` reads no catalogue and no structure report. The shared resolve step composes the hierarchy and matches the rows against the served official structures.

## The resolve step

`web/src/features/imports/resolve.ts` holds `resolveExtractedPlan(input, cache, signal)`, the only catalogue and structure matcher. It accepts a neutral `ExtractedPlan` or the Sisu print's `ExtractedPdfRows`.

It reads the full catalogue once through `readCachedCatalogue` and takes its dataset identity as the operation identity.

The full catalogue index holds every course group by exact code and every module group by exact candidate code and exact `source_version_id`. Every stored version sits among the candidate rows, and the policy versions are marked `selected_by_policy`.

### The batches

The resolve step reads the structure reports it needs in two batches.

The step records the exact version of every module whose `sourceVersionId` matches a catalogue candidate and the sole policy version of every uniquely code-resolved top-level programme before the first structure read.

For a neutral plan, the first batch through `readCachedStudyStructures` reads the programme roots, every version-resolved module group and the sole group of a top-level code.

For the positioned rows, every group a module row's exact code names records its sole policy version first. The first batch then holds the degree-programme groups the module rows name and every group whose code names one group.

For both inputs, one second batch covers roots the walk discovered and a sole selection it recorded.

Every batch is checked against the operation identity with `acceptOperationIdentity`.

### Matching a neutral plan

The resolve step matches each extracted item to one catalogue identity.

A top-level module resolves to a unique `DegreeProgramme` group or to one unique group as a programme. A neutral plan's top-level module with no code stays a null-identity placeholder named as left out. A neutral plan with no resolved programme raises `Invalid plan file`.

A course resolves by exact catalogue code.

A module resolves in this order:

1. exact `sourceVersionId`
2. exact code and exact Finnish-or-English name among the direct module children of its resolved parent's scope
3. for a coded module with no match in its resolved parent's direct-child scope, the catalogue group its exact code names, when that code names one group

A code that names several groups reports the item as ambiguous with its candidates.

A module whose parent scope is unreadable and whose parent has several policy versions or an unsatisfied selection reports `version_choice_pending`, which takes precedence over the fallback.

Unmatched items stay in the plan as null-identity placeholders with their children, and the issues stay transient.

The step writes nothing.

### Matching Sisu print rows

The print's positioned rows are assembled into frames and then matched against the official structures.

- A module row whose exact code names one served degree programme starts a top-level programme at the print's left margin or with no open frame.
- A coded module row with no open frame starts a top-level entry that resolves to its degree programme or the one catalogue group its exact code names. Otherwise it stays a null-identity top-level placeholder reported left out, ambiguous with its candidates or with no match, while its children stay attached as far as they resolve.
- A code-less module row with no open frame is skipped as the education header.
- An indented degree-coded row with an open frame stays in the open frames.
- Every other module row joins the open frames by its printed indentation.
- The print indents its levels to its deepest printed level and wraps deeper rows to the left margin.

A row whose printed column repeats frames or wraps to the left margin is matched against the direct official module children of those candidate frames. The match is by exact code and then exact Finnish or English name, with the unique exact-code fallback for a coded row with a resolved non-waiting default parent.

`version_choice_pending` takes precedence. Several matches or candidate groups report an ambiguity with their candidates.

A course row resolves by exact code and joins the current frame.

A print with no module rows, a course row with no code or no open frame, or rows that yield no top-level entry raises `Invalid Sisu PDF plan`.

## Placement and the profile step

The placement step turns a resolved plan into structure choices and clears the pending plan in the same write.

### Placing a pending plan

`web/src/features/imports/placement.ts` holds `placePendingImport(state, content, unavailable)`. It returns null in three cases:

- no plan waits
- `pendingImportBlocked` is true
- a read the plan needs has not settled

Otherwise it walks each available programme in plan order.

- It reads each scope's official homes again after a placement.
- It selects a matched choice path through `nextChoices`, records the matched owner as the course or module place and descends into a matched module's node.
- A module with a resolved identity and no official scope joins its captured parent through `modulePlacements`. Its own report supplies its added content.
- The step keeps its match only for a null-identity module whose parent scope the version choice had not unlocked, by exact code and then exact Finnish-or-English official name.
- It never re-matches an identity the resolve step set.

An official identity a scope does not capture is suppressed through a null placement, unless a placement record already holds that identity elsewhere.

An identity offered twice in one scope raises `The plan choice is ambiguous`.

### Applying the placement

The returned change clears `pendingPlanImport` in the same write that applies the choices.

`StructurePane` reads `pendingImportModuleIds` and shows the version pickers before that write, and `applyStructure` writes the change atomically. `ImportNotice` renders the transient placement result from `importWording.ts`.

## The dialog and the transfer surface

### The plan dialog

`web/src/features/imports/ImportPlanDialog.tsx` is the one plan dialog. It owns:

- the `Profile name` field with input id `plan-profile-name`, whose placeholder is the next free **New profile** name
- the `Import study plan` title
- the programme names in plan order
- the waiting and omitted items
- the candidates of an ambiguous item
- the existing-profile overwrite action

Each omitted and waiting item shows its label above its reason. The dialog calls `onImport(trimmedName, existingProfileId)` or `onCancel`, and it renders the confirm error.

### The transfer surface

`web/src/features/profiles/ProfileTransfer.tsx` reads the served `study_plan_script` and `study_plan_formats` and builds the configured formats and script. It keeps one pending value that is either a `BrowserImport` or a resolved plan with its issues.

`acceptFile` calls `readImportFile` once under one `AbortController`, with the served instance key as its site. It resolves an `ExtractedPlan` or `ExtractedPdfRows` through `resolveExtractedPlan`, and hands the result to the plan dialog, the shared profile confirmation or the whole-state confirmation.

The **Import** group holds:

- the always-shown area that accepts the own JSON kinds and exactly the configured formats
- the drop note that names the JSON profile export plus the configured format labels
- **Scan code**
- **Copy import script**, only when a script is configured

The **Share and export** group below it holds **Copy link**, **Show code**, **Export** and the help drawer.

A drop accepts one file. A drop of any other number raises `Choose one file`.

The empty Structure area mounts the same transfer with its own **Import** heading, the drop area, the conditional script copy and the same export list, without a help drawer of its own.

### The import confirmation

`web/src/features/profiles/ProfileImportDialog.tsx` is the one profile confirmation of a profile file, a plan link and a plan code. Its optional `onImported` prop runs once after a successful write and before `onClose`, so the scanner page returns to the app.

`web/src/features/profiles/PlanPayloadDialogs.tsx` decodes one encoded payload against the cached catalogue. It renders that confirmation, or the failure dialog, for the plan-link reader and the scanner page.

### The import scripts

`web/src/features/imports/scripts.ts` imports the two complete scripts as raw text from `web/src/features/imports/scripts/sisu-plan.js` and `web/src/features/imports/scripts/peppi-hops.js`.

Each script is one committed file copied verbatim. Nothing assembles or rewrites it. Neither script imports anything, calls `fetch` or names a university.

`Sisu import script` and `Peppi import script` are the two script labels carried by the records. Each record carries its own help key and guide anchor.

## Where a change belongs

- A change to a file reader belongs in its `web/src/features/imports/sisu.ts`, `peppi.ts`, `pdf.ts` or `pdfPlan.ts` module.
- A change to the format list or file dispatch belongs in `web/src/features/imports/formats.ts` and the university table.
- A change to catalogue or structure matching belongs in `web/src/features/imports/resolve.ts`.
- A change to how the Sisu plan print's positioned rows form frames and match belongs in `web/src/features/imports/resolve.ts`.
- A change to how a resolved plan becomes a profile belongs in `web/src/features/imports/plan.ts`.
- A change to how a plan is placed into the structure belongs in `web/src/features/imports/placement.ts`.
- A change to a reason's text belongs in `web/src/features/imports/importWording.ts`.
- A change to a script's text belongs in its own file under `web/src/features/imports/scripts/`.
- A change to the import, configured-format or script help sections belongs in `useImportHelp` in `web/src/features/imports/useImportHelp.tsx`, which builds the `HelpLink` headings and wording bodies shared by the profile panel and the empty Structure of studies import area.

## Tests

| File | Covers |
|---|---|
| `web/src/features/imports/studyPlanImport.test.ts` | Import readers, matching and placement |
| `web/src/features/profiles/ProfileTransfer.test.ts` | Transfer surface and confirmations |

`web/src/features/imports/studyPlanImport.test.ts` covers:

- the Sisu capture and saved-page parse
- the Peppi capture and saved-page parse
- the offer order, the unknown-id refusal and both page refusals
- the import profile and scoped placement, with suppressed uncaptured defaults and one atomic pending clear
- the code match of a null-identity module in a readable scope
- the named omissions with representable courses kept loose
- a neutral-plan top-level module with no code as a null-identity placeholder
- a waiting plan beside restored edits placing nothing
- the extraction of positioned FI/EN rows
- strict catalogue and parent-scope matching with degree-programme and no-open-frame top-level entries
- a non-degree-rooted row print
- nested wrapped code-less rows with exact-name resolution and ambiguity and a unique exact-code fallback
- transient candidates
- a sole version and an unset multi-version module
- a module under a parent waiting for a version choice reported as `version_choice_pending`

`web/src/features/profiles/ProfileTransfer.test.ts` covers:

- the rendered format refusal and whole-state confirmation
- the profile overwrite
- an earlier-format file and a file of another site refused with their own messages and nothing written
- a Peppi saved-page rendering with its script button, format help and drop note
- one study plan that stays transient through cancel and reselect for a PDF, a Sisu capture and a Peppi saved page, with candidates absent from the saved envelope
