# Browser state

The browser state is one local-storage envelope of profiles, held by a single store that re-reads it before every change and writes before it publishes.

## The envelope and its types

`web/src/state/types.ts` defines the shapes:

- `CourseId` is a canonical course identity as a string, and it is the only course key the envelope uses.
- `TabId` is `search`, `compare`, `prerequisites`, `discover`, or `structure`.
- `DisplayLanguage` is `fi` or `en`.
- `ProfileState` holds `language`, `selectedCourseIds`, `completedCourseIds`, `pendingPlanImport`, and one slice per feature: `search`, `compare`, `prerequisites`, `discover`, and `structure`.
- `Profile` is `{ name, state }`.
- `BrowserState` is `{ schemaVersion: 3, currentProfileId, profiles }`.

`web/src/state/defaults.ts` holds the two constructors. `initialProfileState()` returns English, empty course sets, and the initial slice of each feature. `initialBrowserState()` returns `schemaVersion: 3`, the current profile `default`, and one profile named `My plan`.

Each feature owns its slice type and its constructor in `web/src/features/<feature>/state.ts`. `StructureState` in `web/src/features/structure/state.ts` adds `programmeGroupIds`, `moduleVersions`, `courseHolders`, and `courseOrder` to `choices`, `coursePlacements`, and `modulePlacements`. The keys of `courseHolders` are the placed courses, and `placedCourseIds(structure)` returns them.

A course in Unplaced studies has no holder entry and no placement at `UNPLACED_KEY`. It is a selected course with no place, or a null place. `courseOrder` holds canonical course identities in the order the visible structure grids draw their cards, and its constructor value is `[]`. Its consumers are the structure grids and the drawer's added-course list. The resolver, the placement records, and the shared course sets never read it.

`courseHolders` maps each placed course identity to the module or programme that draws it. Each entry holds the holder's group identity and its Finnish and English names, so a surface names the holder without resolving the tree.

A `null` map marks an imported profile whose holders are not computed yet, and every confirmed import stores `null` in place of the map it carries. `CourseHoldersRebuild` mounts the structure session's one writer while the map is `null` and no study plan waits.

`applyStructure` and the structure editor write the map. `courseHoldersField` in `web/src/state/validation.ts` checks a supplied map, reads an absent one as an empty map, and keeps a `null` value.

`moduleVersions` keeps at most one exact official version id per canonical module group. An operation forgets the version entries of the groups that the starting tree renders and the resulting tree does not render. A selection for a group the starting tree does not render keeps its entry. `StructureEdits` holds choices and placements alone.

## One store and one write path

`BrowserStore` in `web/src/state/store.ts` holds the storage object, the snapshot, and a listener set. `createBrowserStore(storage)` reads the envelope and returns the store, and `BROWSER_STORAGE_KEY` (`course-explorer`) is the single key it reads and writes. An absent key at that point resolves to `resetBrowserStore(storage)`, which writes the first-visit envelope through the same reset writer the recovery screen uses.

The store's surface and write path work as follows:

- `getSnapshot` and `subscribe` feed `useSyncExternalStore`. `useCurrentProfile`, `useCurrentProfileId`, and `useProfileSelector` in `web/src/state/` are the React bindings, and `StoreContext` in `web/src/state/context.ts` carries the one store instance.
- The private `#commit(update)` reads and validates the stored envelope once. The callback receives the held snapshot when the serialized stored envelope equals it, and the validated value when the two differ. A local change to one slice therefore reuses the references of every other slice, and another tab's write reaches the callback. It writes the envelope the callback returned. A mutation applies its change and its target, duplicate-name, and last-profile checks to that value.
- A callback that returns its argument writes nothing. When the chosen value differs from the snapshot, that no-op case adopts it and notifies once.
- The private `#write(next)` writes the envelope to storage, assigns the snapshot, and then notifies the listeners. A write that throws therefore reaches neither the snapshot nor a listener.
- `refreshFromStorage()` reads and validates the stored envelope, adopts it when its content differs from the snapshot, and returns the adopted snapshot. An equal value keeps the snapshot reference. A removed envelope adopts the absent-key initial state through `initialBrowserState()` without a write.
- `updateCurrent(update)` calls the update with the current profile state and returns without a change when the update returns the same reference. Otherwise it builds the next envelope and commits it.
- `switchProfile`, `createEmptyProfile`, `saveAsProfile`, `deleteProfile`, and `renameProfile` commit through the same method and keep their synchronous signatures.

`web/src/main.tsx` keeps one module-local active store and registers one `storage` handler for the lifetime of the page. The handler acts on the envelope key and on a cleared storage area only. With a live store it calls `refreshFromStorage`. While the recovery screen is mounted, it mounts the ordinary store again, so another tab's valid write restores the page.

The same module mounts the site's feature bootstrap above the shell. It asks the server for the three switches, the serving dataset identity, and the display label once per visit. It holds the answer in a React context, outside every stored value.

The bootstrap sets the page title to `course-explorer/<display label>`, and the site mark and the footer notice read the same answer.

The bootstrap also mounts the read cache and the discovery cache above the tab panes, and study structures persist in the derived structure store. The caches and the derived store are described in [Async reads, cancellation and request identity](#async-reads-cancellation-and-request-identity).

Every feature action reaches the store through `updateCurrent`:

- `web/src/app/actions.ts` for the language and the prerequisite root
- `web/src/state/course-actions.ts` for the shared course sets
- `web/src/features/<feature>/actions.ts` for the slice a feature owns

## The open tab

The open tab is separate from the saved profiles. `web/src/app/sessionTab.ts` owns it in the browser tab's session storage under the key `course-explorer-active-tab`. `useActiveTab` binds it with `useSyncExternalStore`, and `setActiveTab(tab)` writes it before it notifies.

`openPrerequisites(store, courseId)` writes the profile's prerequisite root first and then moves the browser tab, so another browser tab stays where it is.

## The undo history

`BrowserStore` holds one `ProfileHistory` from `web/src/state/history.ts` for this browser tab. The history lives only in the store object, so a reload ends it, and no part of it reaches local storage or an exported file.

The covered slice, `coveredState(state)`, is `selectedCourseIds`, `completedCourseIds`, `prerequisites.excludedCourseIds`, `prerequisites.completedNodeKeys`, `prerequisites.excludedNodeKeys`, `discover.customCourseIds`, `discover.customEdited`, the whole `structure`, and `pendingPlanImport`. A step recorded with the Discover view also restores `discover.basis`, `discover.list`, and `discover.mode`. The first choice of **Custom** records that view so undoing it returns the earlier basis, list, and mode. `UNDO_HISTORY_LIMIT` is 10. A step keeps the profile state before its action, the covered slice the action left, a `(language) => string` label, and a `whole` flag.

`recordStep(label, run, options?)` is the only way to record a step. While `run` executes, every write it makes joins one open group, so an action that writes twice is one step, and a nested `recordStep` joins the outer group.

The group's earlier state is the profile state its first write changes. The code reads it from the validated stored envelope inside `#commit`.

A group marks itself written only after the storage write succeeds, so a group that writes nothing or whose storage write throws records no step.

At the group's close, a newest step that names another profile or whose left slice differs from the slice the group started from clears the history first, because another tab changed the profile in between.

`undo()` returns `empty`, `refused`, or `undone` with the step's label. It compares the stored open profile with the newest step's left slice through `sameCoveredState`, which compares sorted-key JSON because validation rebuilds object keys. A mismatch clears the history and writes nothing.

A match writes through the same `#commit`. A `whole` step, which an overwriting import is, replaces the profile's state. Every other step replaces the covered fields alone through `restoreCoveredState`, so a view setting changed since stays as it is.

An own write outside a group folds into the newest step when the stored profile before the write equals that step's left slice. The derived `courseHolders` effect and every view-setting writer therefore never make a later undo refuse, while an adopted other-tab change never folds and therefore refuses. Every push, pop, and clear increments `historyRevision()`. `canUndo()` answers whether the history holds a step.

A write that changes `currentProfileId` clears the history: `switchProfile`, `createEmptyProfile`, `saveAsProfile`, `importProfile`, a `deleteProfile` of the open profile, an overwrite that makes another profile current, and another tab's switch. A whole saved-data replacement through `restoreState` or `resetSavedData` clears it once its write lands, so a refused replacement keeps the earlier steps.

## Reading and validation

`web/src/state/validation.ts` is the one validation boundary for the stored envelope and for imported files, and it returns the current shape only. `validateBrowserState(value)` requires:

- a non-array object
- a literal `schemaVersion: 3`
- a nonempty string `currentProfileId`
- a non-array `profiles` record with nonempty string identities
- at least one profile
- an own entry for the current profile
- a nonblank trimmed name on every profile
- names that no two profiles share

An unsupported schema version raises `Unsupported saved browser state schema`, and a missing current profile raises `Saved browser state has no current profile`. The profiles record is built through `Object.fromEntries`, so a stored key is data and never a prototype assignment.

`validateProfileState(value)` fills an absent field from its constructor and checks every supplied one. `language` is `fi` or `en`. The selected and completed identities are arrays of nonempty strings, each without repeats, with the completed set inside the selected set. Each of the five slices is projected onto its current fields.

### The search slice

- `query`: a string.
- `activeOnly`: a boolean.
- `side`: `courses` or `modules`.
- `filters`: an object checked field by field. Its booleans are booleans, its two credit bounds are nullable non-negative values whose minimum does not exceed its maximum, and its two years are nullable positive integers. `prerequisitesCovered` is `any`, `partly`, or `all`, `prerequisitesBasis` is `completed` or `selected`, and `moduleType` is nullable `DegreeProgramme`, `StudyModule`, or `GroupingModule`.

### The compare slice

- `slots`: exactly two nullable nonempty strings, without a repeated course.
- `pickerQuery`: a string.
- `pickerActiveOnly`: a boolean.

### The prerequisites slice

- `rootCourseId`: nullable.
- `courseQuery`: a string.
- `includeRecommended`, `includeInferred`, and `activeOnly`: booleans.
- `basis`: `completed` or `selected`.
- `excludedCourseIds`, `completedNodeKeys`, and `excludedNodeKeys`: string arrays. The two mark arrays keep each nonempty string that matches the node-mark key grammar and drop the others.

### The discover slice

- `list`: `next`, `recommended`, or `recommended_modules`.
- `mode`: `all` or `at_least_one`.
- `activeOnly`: a boolean.
- `basisExpanded`: a boolean.
- `basis`: `completed`, `selected`, or `custom`.
- `customCourseIds`: nullable unique nonempty string identities.
- `customEdited`: a boolean that records whether the custom list was edited by hand.
- `selectedFilter`: `any`, `selected`, or `not_selected`. It reads as `any` when absent.
- `moduleType`: `DegreeProgramme`, `StudyModule`, or `GroupingModule`, or `null` for **Any**. A `null` value stays **Any**, an absent value takes `StudyModule`, and a string other than those three types, including `"any"`, fails validation loudly with no conversion.

### The structure slice

- `programmeGroupIds`: unique strings.
- `moduleVersions`: a required record of nonempty-string identities.
- `choices`: a record of string arrays.
- `coursePlacements` and `modulePlacements`: records of nullable string targets.
- `courseHolders`: a record of holder objects keyed by course identity, or `null` for an import whose holders are not computed yet. Each holder object has a group identity and nullable Finnish and English names.
- `courseOrder`: unique strings.

`initialSearchState()` starts `filters` from `initialSearchFilters()` in `web/src/features/search/filters.ts`: every boolean false, every number null, `prerequisitesCovered` `any`, `prerequisitesBasis` `completed`, and `moduleType` null. An absent `filters` object or an absent field inside it takes its constructor value, so the envelope stays `schemaVersion: 3` and a stored profile is read without a migration or a rewrite.

When the showing side's search results narrow the credit ends inside a stored credit pair, the browser clamps the stored bounds into the ends and writes the pair through `setSearchFilters`.

`initialDiscoverState()` starts the list on `recommended`, the basis on `completed`, and the custom list as `null`. It starts the **Selected** filter on **Any**, the activity scope on, and `moduleType` on `StudyModule`.

A saved list is kept, and a site that does not serve the saved list presents the first list it serves.

The custom list is `null` until the first **Custom** choice copies the showing automatic basis. An empty array is a list the user emptied. Later choices of another basis keep the stored list, so a return to **Custom** brings it back without copying again.

`useStagedDiscoverResults` in `web/src/features/discover/useStagedDiscoverResults.ts` holds the staged view fields: request key, list, next, similarity, and module results, selected filter, activity scope, and module type. It lowers the held rows for `LEAVE_MS` 180 ms and commits the requested view, and commits at once with reduced motion.

`DiscoverPane` keys `DiscoverResults` on the staged view's request key, selected filter, and module type, so a changed key remounts the results and a report under the same request key updates the rows without remounting. `DiscoverPane` passes the live selected course set directly to `DiscoverResults`, so the **Selected** filter follows a course selected while the list is open without a request or a staged commit.

The three site feature switches, the serving dataset identity, and the display label are not part of this envelope. No field of `ProfileState` and no key of the stored object carries them, they are never written or read back, and a site serves its features without a stored switch.

A saved **Compare**, **Prerequisites**, or **Discover** tab therefore stays stored while a site hides the control that changes it. So does a saved **Recommended courses**, **Recommended modules**, or **Next courses** list, or an `includeInferred` value. The stored list is presented again when its switch returns.

A supplied structure object without `programmeGroupIds` or `moduleVersions` is rejected, because the list and the exact selections are the structure's own identity. A supplied `courseOrder` passes through the same unique nonempty-string check as the other identity arrays, and an absent field reads `[]` through the structure's constructor.

A supplied field that fails its check rejects the whole value, with one exception. A mark array throws on a non-string or empty entry, drops each nonempty string outside the node-mark key grammar, and keeps a valid key whose box is not drawn.

An absent slice falls back to its constructor, and an unknown field is dropped. The identity checks are string checks alone: an identity is never resolved against the server or required to be in the catalogue. The structure checks cover types and do not read a rule tree, so a saved placement is retained when a tree traversal does not visit the node it names.

`validateProfile(value)` is the one profile check. It requires a string `name` that is neither blank nor padded with whitespace, then validates `state` through `validateProfileState`. A name with surrounding whitespace is rejected rather than trimmed, so validation never renames a stored or imported profile. `validateBrowserState` calls it for every profile of the envelope.

`readBrowserState` reads `BROWSER_STORAGE_KEY` and hands the parsed value to `validateBrowserState`. An absent key returns `initialBrowserState()` without a write. A stored value that is not valid JSON raises the fixed `Saved browser state is invalid` error, and every other read or validation failure propagates, so invalid stored bytes stay in place.

Before each change the store compares the stored text with the text this tab last wrote. When they are equal, the live snapshot is the stored envelope, so the change takes it without a parse or validation.

The saved card order is part of the structure slice, so a profile file, a whole-state file, profile switching, and a reload carry it with the rest of the profile. A drag writes it through the same `applyStructure` owner as the placement records and the shared course sets.

## The profile and saved-data files

`BrowserProfileFile` is `{ type: "course-explorer/profile/4", site, profile }`, `BrowserStateFile` is `{ type: "course-explorer/state/4", site, data }`, and `BrowserFile` joins the two. `BrowserImport` joins an imported profile file and a state import whose `state` is the validated envelope.

The `site` is the configured stable instance key, and the importer refuses a file whose site differs from this site's key. A profile or state file of an earlier format is refused with no conversion. A resolved study plan is a local pending value in `ProfileTransfer`, not a `BrowserImport` and not a file variant.

`web/src/features/imports/formats.ts` is the format registry. `readImportFile` sends the own profile and whole-state JSON through `parseBrowserImport`, and a configured saved page, plan PDF, or capture through its format reader. A file that no configured format recognizes is refused with `This file is not one of this site's import formats. Use a file type listed in the import area.`

`parseBrowserImport(text, site)` in `web/src/state/store.ts` is the own JSON file-input boundary. It requires an object with an exact string `type` and a nonempty `site` equal to this site's stable instance key. It sends the `profile` of a `course-explorer/profile/4` file through `validateProfile` and parses the `data` string of a `course-explorer/state/4` file through `validateBrowserState`.

A configured saved page, plan PDF, or capture is dispatched by `readImportFile` in `web/src/features/imports/formats.ts` before this boundary, and that reader receives the current site for the profile and state files. `readImportFile` refuses a `course-explorer/profile/3` or `course-explorer/state/3` file with its import-format refusal before `parseBrowserImport` is reached, and earlier formats are refused with no conversion.

A state file carries the exact stored envelope text, which keeps healthy export and broken-data recovery in one format. A profile file carries one name and one state without a source profile identity.

A malformed JSON file is refused by `readImportFile` with the one import-format refusal before `parseBrowserImport` is reached. `parseBrowserImport` itself raises `Invalid import file` for malformed JSON, a missing or non-string `type`, an absent `data` string, and unparsable nested JSON. A direct `parseBrowserImport` call with another string `type` raises `Unsupported file type`, and an invalid payload raises the message of the validator that rejected it. A refused file changes neither the stored value nor the file.

## The pending study-plan import format

`pendingPlanImport` is `null` or one validated resolved plan. Every configured format prepares this one field through `prepareImportedProfile` in `web/src/features/imports/plan.ts`.

`web/src/features/imports/plan.ts` holds the neutral `ExtractedPlan`, the resolved `ImportedPlan`, `ImportIssue`, `ImportIssueCandidate`, `validateImportedPlan`, `prepareImportedProfile`, `pendingImportBlocked`, and `pendingImportModuleIds`. A reader returns the extracted plan, `resolveExtractedPlan` returns the resolved plan with its issues, and `pendingPlanImport` holds only the resolved `ImportedPlan`.

`validateProfileState` sends a supplied value through `validateImportedPlan`, which checks the same recursion, throws `Invalid plan file`, and rejects two non-null top-level programme identities that agree. An absent field and a stored `null` both read as `null`, which is the value a profile holds once the structure places its pending plan.

A pending module item without an identity is matched by its exact official code and then by its exact Finnish or English official name among the direct child modules of the readable parent scope when the structure places the plan. One match is placed with its children, and no match or several matches are named and left out.

The plan carries no issue, candidate, or reason field, so the same validated shape serves every configured format. `normalizeImportedName` and `sameOfficialName` in `web/src/features/imports/names.ts` own the extraction normalization and the exact FI/EN equality. `INDENT_TOLERANCE` in `web/src/features/imports/pdfRows.ts` is the one print indent tolerance.

A supplied profile state that holds a pending plan together with saved choices, places, placed identities, or a card order passes validation, because all four are profile data.

The Structure of studies tab places no such plan, performs no structure write, and shows the shared hold notice, so a profile file or whole-state file keeps the combination as it arrived. A pending plan whose profile holds none of those edits is placed on the first structure read.

## Validation errors and action results

Every validation failure throws an `Error` whose message `errorPresentation` in `web/src/shared/errorPresentation.ts` maps to a wording key. `KNOWN_MESSAGES` holds the app-authored messages.

An `ApiError` with status 422 reads as `Invalid request`. A `BusyError` from a 429 whose response carries `Retry-After` reads as the busy message with that many seconds. Any other status reads as `Request failed ({status})`, and an unknown message reads as `Operation failed` with the raw text as detail. `GraphTooLargeError` is the `ApiError` for a 422 whose body carries reason `graph_too_large`, and the prerequisites pane renders its refusal panel without an error notice.

`web/src/main.tsx` creates the one store inside a `try` and mounts it. A read failure mounts `StorageRecovery` instead, and the stored bytes stay in place.

`useAction` in `web/src/shared/useAction.ts` wraps a UI action. It accepts a synchronous or asynchronous action, clears the error when the action succeeds or its returned Promise fulfills, and exposes a thrown error or a rejected Promise as its error otherwise. Its optional `clearAfterMs` clears the message after that long. `ProfileButton` passes `PROFILE_NOTICE_MS` for both of its actions.

## Saved-data recovery

`web/src/features/profiles/StorageRecovery.tsx` renders the startup failure as `ErrorNotice` in English, and its own controls state their text in English as well. No valid profile language exists on this screen, so no profile language is available to read.

- **Export saved data** reads the site key through `POST /api/features` when it runs, then calls `exportSavedBrowserData(window.localStorage, site)`. That function reads `BROWSER_STORAGE_KEY` once and wraps the string unchanged in a state file. A failed feature read shows its error on the screen and downloads nothing. The stored text is never parsed, validated, or displayed, so unreadable data leaves the browser exactly as it is. A missing key raises `There is no saved data to export`.
- **Reset saved data** opens a dialog titled **Reset saved data** that states that every profile of this browser is deleted and the browser starts with a profile named My plan. Cancel, Escape, and a click outside the dialog write nothing.
  - The confirmation calls `resetBrowserStore(window.localStorage)`, which writes `initialBrowserState()` and returns a live store, and the bootstrap mounts it without a page reload.
  - A failure leaves the recovery screen and its data in place and shows the failure on the screen itself.

The download helper is `downloadBrowserFile(file)` in `web/src/features/profiles/files.ts`. It derives the name from the typed file.

A profile file downloads as `course-explorer-profile-<profile name>.json`, where every character a path segment cannot hold and every character from U+0000 to U+001F becomes `_`. A state file downloads as `course-explorer-saved-data.json`.

The helper serializes the wrapper with `JSON.stringify(file, null, 2)`, builds a JSON `Blob`, clicks a temporary anchor over an object URL, and releases both. A profile name never becomes a path.

## Profile, file and state operations

The store's profile, file, and state operations behave as follows:

- `switchProfile(id)` requires a profile that the envelope holds and returns without a write when the identity is already current.
- `createEmptyProfile(base)` commits through the same method. It trims the base, takes the first free name (`base`, then `base 2`, `base 3`), builds the profile from `initialProfileState()` with the open profile's `language`, and makes it current. No other profile's state changes, and a blank base raises the writer's blank-name error.
- `saveAsProfile(name)` trims the name, rejects an empty name and a name that another profile holds, builds an identity from `crypto.getRandomValues`, copies the current state with `structuredClone`, and makes the copy current.
- `deleteProfile(id)` requires a profile that the envelope holds and refuses to delete the only profile. Deleting the current profile selects the first profile in insertion order.
- `renameProfile(id, name)` trims the name, rejects an empty name and a name that another profile holds, returns without a write when the name equals the stored one, and changes the name only.
- `exportProfile(id)` refreshes the envelope, requires that profile, and returns a `BrowserProfileFile` holding an independent copy. Exporting a profile does not make it current.
- `exportState()` delegates to `exportSavedBrowserData`, so a whole-state file holds the stored bytes.
- `importProfile(profile)` takes the profile of a parsed import file, builds a fresh identity, and makes it current. An empty name and a name that another profile holds are refused without a write, and the name and copy rule is shared with `saveAsProfile`.
  - `ProfileTransfer` calls this method after the confirmation that names an imported profile whose name no saved profile holds.
  - A profile that holds a waiting plan beside saved choices or places is imported unchanged and is not placed automatically.
- `overwriteProfile(id, state, label)` requires a profile that the envelope holds, replaces that profile's state with an independent copy, and keeps its name. It makes it current and records one whole-state undo step under `label`. `ProfileTransfer` calls it after the confirmation of a profile or study-plan import whose name a saved profile already holds, so that profile keeps its identity, and passes the `Import into {name}` label.
- `restoreState(state)` writes the envelope of a parsed whole-state file and replaces the saved data as a whole. It neither merges nor keeps a backup. `ProfileTransfer` asks for its confirmation before it calls this method and reloads the page. An envelope whose profile holds a waiting plan beside saved choices or places is written unchanged and is not placed automatically.
- `resetSavedData()` writes `initialBrowserState()` through the same writer. `resetBrowserStore` in `web/src/state/store.ts` wraps it, and that wrapper has the two callers. `createBrowserStore` calls it for a first visit, and the confirmed recovery reset in `web/src/main.tsx` calls it and mounts the live store it returns.

`ProfilePanel` in `web/src/features/profiles/ProfilePanel.tsx` owns the list, the empty-profile control, the copy form, the transfer controls (`ProfileTransfer`), the rename dialog, and the delete dialog, with the shared `.icon-btn` rename and delete buttons on each row. It hides the delete control while the profile list holds one profile.

`ProfileTransfer` in the same folder owns the drop area and file picker, the one read through `readImportFile`, the **Import** group with its drop area, **Scan code**, and conditional **Copy import script**. It also owns the **Share and export** group with **Copy link**, **Show code**, **Export**, and its help drawer, and the export disclosure.

**Show code** opens `ShowCodeDialog` with the prepared payload while the payload is ready, and **Scan code** navigates the window to `/scan`. It keeps one pending union of a `BrowserImport` and a resolved `{ kind: "plan"; plan; issues }` value.

`ImportPlanDialog` owns the **Import study plan** dialog, its `#plan-profile-name` field, its programme and issue lists, and its **Import** or **Overwrite** action. The whole-state confirmation stays in `ProfileTransfer`, and the profile confirmation is `ProfileImportDialog`.

One `AbortController` covers the read and the resolve, so unmount aborts it and an aborted result is discarded without a late error.

Its `importOnly` prop renders the **Import** heading, the drop area, the conditional script copy, and the same export disclosure without a help drawer of its own, for the empty **Structure of studies** tab.

A profile file and a whole-state file wait in one pending value until that confirmation, which reads the store at confirmation time. A profile import creates the profile through `importProfile`, or replaces the saved profile that holds the imported name through `overwriteProfile`. A study plan prepares the profile with `prepareImportedProfile` in `web/src/features/imports/plan.ts` through the generic dialog. A canceled, dismissed, or failed confirmation writes nothing.

`ProfileImportDialog` in `web/src/features/profiles/ProfileImportDialog.tsx` is the one profile import confirmation. It holds the imported profile, finds a saved profile by the trimmed imported name, states whether the import creates or replaces it, shows the existing-name notice, and performs the `overwriteProfile` or `importProfile` write on confirm.

It keeps the last profile on screen through the close animation, and the profile file import and `PlanPayloadDialogs` both render it. Its optional `onImported` prop runs once after a successful write and before `onClose`, and a cancel and a failure never call it.

`copyTextToClipboard(text, host)` in `web/src/features/profiles/copyText.ts` is the one selection copy path. It selects the text in a temporary readonly `.profile-snippet-hold` textarea appended to `host`, calls `document.execCommand("copy")`, then removes the element, restores the focus and the earlier selection, and returns whether the copy succeeded.

`ProfileTransfer` copies the configured script through it and reports `Import script copied` or `Could not copy import script`. It copies the prepared plan link through it and reports the link notice or `Could not copy link`.

A successful copy clears any earlier notice timer and restarts the green copy notice lifetime, and the timer is dropped on unmount. `ProfileButton` owns the profiles menu, the store calls, and the store it passes to the panel.

`ProfileNotice` in `web/src/features/profiles/ProfileNotice.tsx` is the one presentation wrapper for the profile menu's transient notices. It animates the height and opacity of the content it holds, keeps that content through the exit, and draws it at once under reduced motion.

It exports `PROFILE_NOTICE_MS`, 5000 milliseconds, which `ProfileButton` passes to both of its `useAction` calls and `ProfileTransfer` uses to clear the copy notice.

`ProfilePanel` wraps its save and rename error branches in it, and `ProfileTransfer` wraps the copy success, whose green box reuses the alert box with the course-status tone.

## The plan link

`web/src/state/planLink.ts` owns the compact plan format, its encode and decode, and the address helpers. A payload is the base64url, without padding, of the bytes `[version, ...deflateRaw(body)]`, where `version` is `3`. The body is the UTF-8 JSON text of `{ "n": name, "s": state, "t": table }`, and `table` is the base64url of the shortened ids in first-use order, five bytes each.

The id namespace is one set: `courses[].group_id`, `modules[].group_id`, and `modules[].candidates[].source_version_id` of the served catalogue. A short id is the first five bytes of the big-endian 64-bit FNV-1a hash of the id's UTF-8 bytes. The serving-artifact build writes every catalogue id's key once as a sorted binary key set, and `/api/plan-keys` serves it.

The encoder hashes only the ids the open profile uses and binary-searches that key set, so it never builds a catalogue-sized lookup. The decoder builds the full catalogue's five-byte key map once, counts an identity yielded twice in the catalogue walk once, and refuses a key that matches no identity or several identities.

`SLOTS` in `planLink.ts` is the one position list, and the encode and decode walks both read it: the selected and completed identities, the comparison slots, the prerequisite root and excluded identities, the two node-mark arrays, the custom basis, the structure programme order, placed identities and card order, the four structure maps, and the `groupId` and `versionId` of every pending plan entry at any depth.

A text value at one of those positions is written as an integer table index when the whole string is a catalogue id. It is written as a `{ "k": [...] }` run of literal strings and table indexes when its segments separated by `/` or `:` include one, and as it is otherwise.

A map is written as an array of `[key, value]` pairs in the object's order. `structure.courseHolders` is never written, and the receiving Structure of studies session rebuilds it.

Decoding parses the header, refuses any version other than `3`, including an earlier version, with `Unsupported plan link version` and no conversion, inflates the body, and rebuilds every value and pair. An identity yielded twice in the catalogue walk counts once. A key that matches no identity or several identities refuses the whole link with `This plan link does not match this site's courses and modules`.

A payload that is not base64url, does not inflate, does not parse, or is shaped wrongly refuses with `Invalid plan link`. The decoded profile reaches `validateProfile` before any caller sees it, and another validation failure becomes `Invalid plan link` with the original error as its cause.

`usePlanLink(profile, enabled)` in `web/src/features/profiles/usePlanLink.ts` prepares the payload and the address ahead of the click through `readCachedPlanKeys`, so the copy runs inside the user gesture that the selection path needs on a phone. The prepared payload is what **Show code** draws. A newer profile starts a new calculation and drops a result that arrives after it, and an unmount drops its own.

`PlanLinkImport` in `web/src/features/profiles/PlanLinkImport.tsx` reads `#plan=` on mount and on every hash change, removes the fragment at once through `history.replaceState`, and hands `{ text }` to `PlanPayloadDialogs`.

`PlanPayloadDialogs` decodes it against the cached catalogue and renders the profile confirmation, or its own dialog with the failure title, an `ErrorNotice`, and one **Close** button. A refused payload writes nothing.

`App` mounts the reader in the app branch, so the docs route and an unrelated hash are left alone, and the scanner page hands the same component the payload it rebuilds.

### The flashing code

`web/src/state/planFrames.ts` owns the frame text and the collector of the flashing transfer. One frame reads `"<index>/<total>:<piece>"`, with a 1-based index, both numbers of one to four digits, and a non-empty slice of the base64url payload.

`splitPlanFrames(payload, pieceBytes)` cuts the payload into pieces of that many characters and writes one frame per piece, and `readPlanFrame(text)` returns the frame it reads or null for any other text, so a code that is not a plan frame is ignored.

A collection is `{ total, pieces }`. A frame whose total differs replaces the collection, a repeated index keeps the first piece, and the pieces joined in index order are the payload, which the collector returns once the collection holds every piece. The module holds no timer, no camera, and no drawing, and the plan format's decode checks the payload the collector returns.

`codeTransfer.ts` in `web/src/features/profiles/` is the one place the transfer's tuning values live: 300 payload characters per frame, 8 frames a second, error correction level `L`, and a quiet zone of 4 modules. The same file bounds the canvas at 560 pixels a side and the image handed to the reader at 800 pixels on its longer side.

`planCode.ts` encodes every frame at the largest QR version any frame of the series needs, so a shorter last frame and a two-digit index never change the size of the drawing. It paints one matrix black on white at a whole-pixel module size. `PlanCodeView` draws the first frame in a layout effect, advances one frame per interval, wraps to the first, and clears the interval when the payload changes or the view leaves.

`uqr` draws a frame and `jsqr` reads one. The scanner hands every browser the same reader, so one decoding behavior serves all of them, and it draws each camera frame into an off-screen canvas whose longer side is at most 800 pixels. No code branches on a built-in reader.

`useCameraScanner` in `web/src/features/scan/useCameraScanner.ts` is the one camera stream and frame loop behind `ScanPage` in `web/src/features/scan/ScanPage.tsx`. `ScanPage` collects the pieces in a ref, renders its status row through `DiscoverMeter`, and opens `PlanPayloadDialogs` with the rebuilt payload. `scan.css` in the same folder holds the page frame and the camera viewport.

## Selected and completed courses

- `toggleCompleted(store, courseId)` in `web/src/state/course-actions.ts` adds the identity to `completedCourseIds` and to `selectedCourseIds` when it is not completed, and removes it from `completedCourseIds` alone when it is. A completed course is therefore always selected. Every caller wraps the call in `store.recordStep`, so one completion is one undo step: `useCourseCompletion`, `StructureCard`, and the structure editor's rule-course completion, which selects the course in the same step.
- `useCourseCompletion` in `web/src/shared/course/useCourseCompletion.tsx` is the shared interaction of the course menu's **Mark completed** and the graph's **Complete** button.
  - A selected course calls `toggleCompleted` at once.
  - An unselected course opens a `ConfirmDialog` from `web/src/shared/ConfirmDialog.tsx` and calls `toggleCompleted` once on confirmation, so the selection and the completion are written in one update. Canceling writes nothing.
  - Unplaced studies render the selected identities that no structure node holds, so the confirmed addition needs no placement record.
  - The hook shows its notices from a `notices` argument. `always` on the course menu reports a completion, a removal of a completion, and an addition to Unplaced studies, and `added-only` on the graph reports only the addition. The addition notice links **Unplaced studies** to the list through `revealUnplacedStudies` in `web/src/features/structure/reveal.ts`.
  - Every notice it shows is the undoable notice of `useUndo`, so the text of the step is the text of the notice.
- `addCoursesToFreeChoice(store, courseIds)` appends the identities that are not already selected, de-duplicated through a `Set`, and leaves the completion set alone. It returns the number the latest stored envelope gained, read inside the update callback, so a repeated request returns zero and a failed write throws without a count.
- `placeCourseInUnplaced(store, courseId)` puts one course in **Unplaced studies** as a loose selected course. It selects the identity, writes a `null` place for it, drops it from the placed identities, and forgets its holder.
  - The completion set is untouched, so the course menu's move and keep-loose answer share this one owner, and each of those actions records one step.
  - The course menu's **Add to Unplaced studies** action on an unselected course calls `addCoursesToFreeChoice` and changes only the selection, so it writes no placement record.
- `removeCourseFromSelection(store, courseId, removeCompletion)` takes one course out of the selection and out of the structure. It writes a `null` place, drops the placed identity, and forgets the holder, and it removes the completion as well when the flag asks for it. A deselection that keeps the completion calls `placeCourseInUnplaced` instead.
- The notice API, its provider, its stack, and its placement are described in [Shared interface components](/docs/frontend/shared-interface.md#notices). `useNotice` in `web/src/shared/useNotice.ts` reads that API, and no notice is stored in a profile or in browser storage.
- `applyStructure` in `web/src/features/structure/actions.ts` writes the structure slice with `selectedCourseIds` and `completedCourseIds` in one change. The structure editor is described in [Structure edits](/docs/frontend/structure-edits.md#selection-migration-and-the-shared-sets).
- `removeCourseFromSelection` in `web/src/state/course-actions.ts` writes those three fields together for one course.

## Per-feature slices and wording

`ProfileState` holds one slice per feature, named `search`, `compare`, `prerequisites`, `discover`, and `structure`. [Reading and validation](#reading-and-validation) lists the fields each slice holds and the check every supplied field passes.

`UI_TEXT` in `web/src/shared/wording.ts` holds one `{ en, fi }` entry per app-authored string, keyed by the English literal, and `UiTextKey` is the key union. `uiText(language, key, values)` selects the entry, substitutes the named `{placeholder}` values, and throws on an unknown key or on a placeholder that has no supplied value. A context suffix such as `Completed (basis)` or `Completed (course)` splits one English word into the Finnish form the context needs.

`searchMethodLabel` maps a `SearchMethod` token to its key. `reasonText` maps a backend reason token to its key and shows an unknown token in raw form, and `diagnosticText` appends the detail under the localized `Original technical detail` label. `useWording()` reads the language from the current profile and returns `t`, so every component renders in the language of the open profile.

## Async reads, cancellation and request identity

A dataset-bound read is published through one rule, and the stores and caches above the tab panes hold its successful results while the app is open.

### The read cache

The bootstrap mounts one `ReadCache` above the tab panes for catalogue, course-summary, course search, module search, comparison, prerequisite, coverage, and structure reads, and for the minimum route calculation. It holds the successful reports of those reads and the settled route result, survives tab and profile changes, and is never written to local storage or session storage.

`web/src/app/cachedRead.ts` is the one publication rule for a dataset-bound successful read:

- `readCachedReport(cache, key, read, signal)` returns a held successful value without a request. Otherwise it captures the cache identity, reads once, calls `acceptDatasetRead`, and stores the report under its own identity.
- `acceptDatasetRead(cache, startingIdentity, responseIdentity, signal)` stops a canceled read, rejects a response of the previous dataset when the cache already observed another one, and records the response identity. An older outstanding read therefore never rolls the cache backwards.
- `ReadCache.observeDatasetIdentity(identity)` performs the identity-change clear, and `put` delegates to it. The cache keeps one bounded map of successful values and no error or canceled response.

### The discovery cache

`DiscoveryReportCache` in `web/src/app/discoveryCache.ts` holds four reports for each of the three lists: next courses, recommended courses, and recommended modules. It is scoped to the serving dataset identity, drops one report 30 days after it was stored, and writes its successful reports to a local-storage envelope.

`DiscoveryReportCache` implements the same `ReportCache` surface as the read cache, with one four-entry map per discovery list. It is mounted by `DiscoveryCacheProvider` in `web/src/app/DiscoveryCacheProvider.tsx` above the tab panes, inside the read cache's provider, and `useDiscoveryCache` reads it from context. A hit reads memory alone, and `put` adds the report and rewrites the stored envelope.

The stored envelope carries version 2 and holds the dataset identity, the three per-list entry arrays, and the storing time of every entry. The cache discards an envelope of another dataset identity or version, including a version 1 envelope or one without the module array, and it never converts one.

An entry older than 30 days is dropped on read. An envelope above 2097152 bytes evicts the least recently used entry of the list that holds the most, again and again until it fits.

### The derived structure store

Study structures persist in the derived structure store, keyed by the serving dataset identity, the canonical root, and the exact selection key that produced them. That store holds no profile value.

`web/src/features/structure/structureStorage.ts` owns the IndexedDB database `course-explorer-structures`, version 3, with the object store `reports` keyed by `[datasetIdentity, rootGroupId, selectionKey]`. Its upgrade deletes the `reports` store when the database holds one and creates it again, so the store holds only reports that carry the member identities. The database holds derived reports alone, so localStorage is untouched.

Every operation prunes the entries of other identities in the same transaction, settles on transaction completion, rejects an open, blocked, or transaction failure, and closes the connection. It stores no mark, completion, profile setting, timestamp, or query.

The structure reads share one owner. `web/src/features/structure/structureReads.ts` returns every requested root from the read cache, then from the persistent store, then from one batch request for what remains. The cache key is `["study-structure", rootGroupId, moduleVersionKey(moduleVersions)]`, and the request carries the same map. It caches only per-root reports, persists only the roots a response returned, and settles an unavailable or version-selection-required root for that operation alone.

A held per-root report carries the member course identities the response named for that root beside its structure, so a module surface lists them from the report it already holds. `moduleVersionKey` in `web/src/features/structure/moduleVersions.ts` is the canonical JSON of the map's entries sorted by group, and it is an identity helper, not a resolver. A network response of another dataset identity cannot mix roots of the previous identity into the result.

### The catalogue reads and lookups

`web/src/shared/course/reads.ts` wraps the course-summary read in that rule under `JSON.stringify(["course-summaries", identifiers])`, preserving caller order and repeats. Empty input returns an empty identity-tagged report without a request.

`web/src/shared/course/catalogue.ts` reads three catalogue reports through one shared `coalesced` helper. Each report has its own key and its own module-local `WeakMap` keyed by the cache: the full official catalogue under `JSON.stringify(["catalogue"])`, the small filter-options report under `JSON.stringify(["catalogue", "filters"])`, and the sorted plan-link key set under `JSON.stringify(["plan-keys"])`. Each pending fetch settles and is removed.

`web/src/shared/course/useIdentityGatedRead.ts` holds the shared identity-gated lifecycle for the two catalogue hooks. `useCatalogueRead.ts` wraps it for the full catalogue read, and `useCatalogueFiltersRead.ts` wraps it for the small filter-options read. The Search pane reads only the filter options as soon as the tab opens, so it does not download the course and module rows.

Structure's add-search, its module version picker, and the drawer course and module lookups read the full catalogue in the browser, which carries every course group and every module version in current-first order. The Compare picker and the prerequisite root picker call the same course lookup over that catalogue.

`useCourseLookup` and `useModuleLookup` narrow that full catalogue locally. A module lookup returns one row per canonical group, carrying the group's full candidate list and the displayed candidate's code and names. It therefore never raises for an ambiguous group and never chooses a version. The group matching rule is stated in [Search](/docs/backend/search-and-discovery/search.md#the-full-official-catalogue). A course lookup has no error path of its own.

Both lookup hooks memoize their narrowing result over the catalogue, the query, and the language, and the course lookup also memoizes over the course activity scope. The module lookup memoizes its group rows without an ambiguity branch. The drawer search memoizes its category filter over the module results and the chosen category.

The lookup list in `web/src/shared/LookupVirtualList.tsx` owns only transient measurements and transient row focus. It draws the rows near the visible part of its scroll owner, three rows beyond it on each side. It keeps the first row, the last row, and the focused row drawn, so Tab enters and leaves the list in DOM order while the keyboard still moves between every logical row.

It keeps one index-to-key reader and one scroll-owner reader across a scroll render, and each caller passes a module-scope key function. It returns focus to the surface's query field, through the ref the surface supplies, when a focused row disappears and the list held that focus, and it never takes focus from a control outside the list.

A surface without a query ref, such as the version picker, passes no ref. No measurement or focus enters the stored envelope, the read cache, or the derived structure store.

### The request keys

| Owner | Key |
|---|---|
| `useSearch` in `web/src/features/search/useSearch.ts` | `JSON.stringify(["search", request])` for the courses side and `JSON.stringify(["module-search", request])` for the modules side |
| `useComparison` in `web/src/features/compare/useComparison.ts` | `JSON.stringify(["comparison", a, b])` in caller A/B order |
| `useDiscovery` in `web/src/features/discover/useDiscovery.ts` | `JSON.stringify([list, list === "next" ? request : recommendationsRequest])` in the discovery cache |
| `usePrerequisitesCoverage` in `web/src/features/search/usePrerequisitesCoverage.ts` | `JSON.stringify(["prerequisites-covered", request])` through `readCachedReport` |
| `useCourseSummaries` in `web/src/shared/course/useCourseSummaries.ts` | `readCachedCourseSummaries` |
| `usePrerequisiteReport` in `web/src/features/prerequisites/usePrerequisiteReport.ts` | The graph's structural key through `readCachedReport` |

- For `useSearch`, each side's key holds every submitted request field of its own side, and each is checked inside its own submitted-read effect.
- For `useDiscovery`, the effect decodes the key and depends on that key, the cache, and the basis flag rather than on the caller's request or list references. It asks for nothing without a basis.
- For `usePrerequisitesCoverage`, the read is keyed on the request's JSON and returns the set of the current request alone.
- `useCourseSummaries` holds the requested courses that already arrived while others load.
- `usePrerequisiteReport` marks `ready` only for the settled response of the active root and its exact key.

`ComparePane` and `ComparisonReplaceDialog` call `useCourseSummaries` twice, with a singleton identifier list for an occupied slot and an empty list for an empty slot or a closed dialog. A change to one slot reads only the course that takes it, and the other slot's summary comes from the cache under its own key.

Every one of those hooks aborts its pending read on an input change or unmount and drops a settled result whose signal is aborted. A hit sends no request.

### The minimum route

`useMinimumRoute` in `web/src/features/prerequisites/route/useMinimumRoute.ts` keeps its own route key, which covers the dataset identity, the structural graph key, the complete live input key, and the allocation limit. It starts one disposable worker only on an explicit click. A successful outcome joins the same `ReadCache` before the hook publishes it, and every input, readiness, report, dataset, pane, or unmount change aborts the worker and drops the visible result.

### The structure reads

`usePlacedContent(courseIds, moduleIds, moduleVersions, allowUnrepresented = false)` in `web/src/features/structure/usePlacedContent.ts` is the one Structure hydration owner, including the programme reports. It reads missing courses through `readCachedCourseSummaries` once and all missing modules through `readCachedStudyStructures` once under the same map.

A missing requested course becomes `unavailableCourseIds` only with `allowUnrepresented`. The structure response's unavailable identities become `unavailableModuleIds`, and its selection-required identities become the separate `versionSelectionRequiredIds`.

Both settled module lists are excluded from missing-root detection and cleared when the selection key changes. A failed summary request is never converted into an omission. Its hydrated state, extension rule, and request handling are described in [Structure pane](/docs/frontend/structure-pane.md#request-handling).

`useProgrammeActions` and the `addModule` operation of `useStructureEditor` read through `readProspectiveStructure` in `web/src/features/structure/structureReads.ts`, which is the one prospective-read owner for both. Each caller builds its prospective map from the refreshed stored map plus its picked exact id, and the owner reads every current programme root, every placed module root, and the candidate under that map.

It reuses supplied content only when both its dataset and selection identities match and every requested root is present, and otherwise reads the whole requested set once.

`useProgrammeActions(content, extend, confirmMoves, contentDatasetIdentity, contentSelectionKey)` and the matching options of `useStructureEditor` name the identity of the content they were rendered from, so a supplied report answers an operation only while both identities are current.

Each operation aborts the previous one, captures `store.getSnapshot().currentProfileId`, the programme list, and the base selection key before the read, and refreshes the saved envelope after it. A report that arrives after a profile switch, programme-list change, or selection change is discarded.

A module operation reports a changed programme list, a changed version selection, and a changed serving dataset as three distinct messages, while `useProgrammeActions.refreshed` returns without a write on a changed profile, programme list, or selection.

A module operation holds its abort controller, its pending identity, and its visible error across the move confirmation as well. It refreshes the saved envelope before the question and after the answer, refuses a profile, programme list, or selection that moved on, and derives its write from the current profile state inside the store callback.

A pick that conflicts with another version of the same group raises `Another version of this module is already selected` and writes nothing.

### The search session

`App` renders `<TabCarousel key={currentProfileId} />`, so a profile switch remounts the carousel and its search session and unmounts every pane hook that owns a request. `SearchSessionProvider` in `web/src/features/search/SearchSession.tsx` sits above the panes, so the submitted searches of both sides and their held reports survive a move between tabs and are dropped with the remount.

## Where a change belongs and what covers it

- A field that must survive a reload belongs in `ProfileState` in `web/src/state/types.ts`, its initial value in `initialProfileState()` in `web/src/state/defaults.ts`, its slice type and constructor in `web/src/features/<feature>/state.ts`, and a check in `validateProfileState` in `web/src/state/validation.ts`.
- A profile field that holds an identity, a graph-box key, or a structure node path joins `SLOTS` in `web/src/state/planLink.ts`, so it travels in a plan link. A change to the format itself belongs in `web/src/state/planLink.ts`.
- The frame text and the collector belong in `web/src/state/planFrames.ts`, and its bounds belong in the pattern of `readPlanFrame`. The piece size, the frame rate, the error correction, and the quiet zone of the flashing transfer belong in `web/src/features/profiles/codeTransfer.ts`.
- A change to a shared course set belongs in `web/src/state/course-actions.ts`. A feature-owned change belongs in that feature's `actions.ts`, reaches the store through `updateCurrent`, and returns the same state reference when nothing changes.
- A change to the plan of the open profile is recorded as one undo step. Its action wraps its writes in `store.recordStep`, its notice goes through `useUndo().show`, and a step that shows no notice is undone by the keyboard shortcut alone. A view setting and a profile operation record no step. [Notices](/docs/frontend/shared-interface.md#notices) states the notice side.
- An exported file kind belongs in the `BrowserFile` union in `web/src/state/types.ts`, an imported kind belongs in `BrowserImport`, and each imported kind takes one case in `parseBrowserImport`.
- A request or report type the served models define belongs in `web/src/api/types.ts`, which re-exports `web/src/api/generated.ts`. The command `uv run python scripts/generate_web_types.py` writes the generated file through `web/tools/schema-to-ts.mjs`, and its `--check` option fails when the committed file differs from the generated text.
- An app-authored string belongs in `UI_TEXT`. A message that the error boundary should read in the profile language belongs in both `UI_TEXT` and `KNOWN_MESSAGES`.

### Test coverage

`web/src/state/profiles.test.ts` covers:

- profile isolation across a reload
- the projected prerequisites slice
- `saveAsProfile` with an independent copy and a refused duplicate name
- creating an empty profile from the initial state with the open language and the next free name
- deleting the current profile selecting the first of those left
- rename changing the name only
- the stored value left as it is after a refused operation
- a stale tab applying its change to the stored envelope
- an exported profile imported as an independent current profile with its duplicate name refused and an unknown holder map
- a full-state restore from an exported envelope with every profile's holder map unknown

`web/src/state/history.test.ts` covers:

- one action's two writes undone as one step
- a view setting typed after a step surviving its undo
- a derived own write folded into the newest step
- the bound of 10 dropping the oldest step
- an overwriting import restoring the whole earlier state
- another tab's covered change refusing and clearing the history while its view-setting write does not
- a profile switch clearing it
- a refused storage save recording no step while a later action still records and undoes
- a refused whole-state replacement keeping the history

`web/src/state/course-actions.test.ts` covers:

- completion persisted as a subset of the selection
- an added course persisted once with its completion and the count its latest stored envelope gained

`web/src/app/language.test.ts` covers:

- the language control switching every shell word and leaving the profile name and the study slices untouched

`web/src/shared/ErrorNotice.test.ts` covers:

- one localized summary with the diagnostic text under the localized label

`web/src/features/compare/actions.test.ts` covers:

- slot uniqueness
- the write-free duplicate and full-slot refusals
- a slot removal that leaves the study slices at their references and the saved study values as they are

`web/src/features/compare/ComparePane.test.ts` covers:

- one slot's replacement summary read while the other slot's card stays the same node

`web/src/features/compare/results.test.ts` covers:

- an unavailable meter rendered apart from a zero value
- the meter positions held during a slot change until its report settles

`web/src/features/discover/DiscoverControls.test.ts` covers:

- a new profile opening on Recommended courses with the three tabs in order
- a saved list kept with its write-free selected tab
- an embeddings-off site falling back to Next courses
- the first Custom choice copying the showing basis without recopying and its own undo step restoring the earlier basis while the older step is left
- the custom editor adding and removing courses
- recommended result rows that stay the same node after another tab adds a comparison course
- a recommendation report read from the discovery cache of its own dataset identity and not another
- the chosen-basis-list request key with live Not selected and Selected narrowing
- one completion request carrying only the completed list

`web/src/features/discover/DiscoverModules.test.ts` covers:

- the three list tabs in the decided order with the module request as the only discovery read
- module rows with their type, code, credits, and Similarity meter opening the module menu
- the version prompt's Cancel returning focus to its row
- the menu offering no structure action while a structure waits for a version choice
- the type choice plus the structure exclusion narrowing the held report
- an empty report naming Active only and never Type

`web/src/features/search/filters.test.ts` covers:

- the pure course and module predicates:
  - hiding completed and selected
  - a missing credit value passing
  - a credit overlap
  - a course year
  - coverage membership
  - a module type
  - one module row per group under a stated year by the report's stated-year `version_rank` choice or under **Any** by its `any_year_rank` choice, with ties kept in report position
  - the set-filter count

`web/src/features/search/SearchPane.test.ts` covers:

- the activity re-read inside the filter panel on each side with its own `include_inactive`
- an entrance marker on a new answer that ends with its animation and none on a flip
- a report held on each side with the modules filter list's Type, Credits, Academic year, and Active only controls
- the panel narrowing the held report with one coverage read that carries the sets, basis, mode, language, inference flag, and activity scope
- the minimum Credits input carrying the `front-handle` marker at the right end

`web/src/features/structure/model.test.ts` covers:

- choice resolution
- single placement
- the projection of the rule kinds

`web/src/features/structure/edits.test.ts` covers:

- the scoped reset
- the resolved-destination placement of an added module

`web/src/features/structure/actions.test.ts` covers:

- the selection migration
- the completion that outlives a deselection
- the Unplaced studies reset with the version entries of the groups it removes
- a shared course moving into the later holder and staying out of an untouched holder
- the scoped programme replace and reset with their surviving and departing version selections
- deleting a programme with the selections of its root and nested module

`web/src/features/imports/studyPlanImport.test.ts` covers:

- the Sisu and Peppi capture and saved-page parse
- the format order and refusals
- the import profile and scoped placement with one atomic pending clear
- the code match of a null-identity module in a readable scope
- the named omissions with the representable courses kept loose
- a restored profile that keeps its saved edits and waiting plan without an automatic write
- positioned FI/EN row extraction
- strict catalogue and parent-scope matching with transient candidates
- a module under a parent waiting for a version choice reported as `version_choice_pending`

`web/src/features/profiles/ProfileTransfer.test.ts` covers:

- the rendered format refusal and whole-state confirmation
- the profile overwrite
- an earlier-format file and a file of another site refused with their own messages and nothing written
- a Peppi saved-page rendering with its script button, format help, and drop note
- one study plan that stays transient through read, cancel, and reselect for a PDF, a Sisu capture, and a Peppi saved page, with candidates absent from the saved envelope

`web/src/state/planLink.test.ts` covers:

- a 200-course profile with every position
- a nested plan
- a module whose group identity repeats as its version identity
- a module version outside the catalogue carried through a link and rebuilt identically
- the refusals of an unknown version, a changed catalogue, a truncated payload, and a non-base64url payload
- the cross-language key values

`web/src/features/profiles/PlanLinkImport.test.ts` covers:

- a link read once, its fragment removed, its confirmation canceled and then imported into the current profile
- a damaged link refused with nothing written

`web/src/state/planFrames.test.ts` covers:

- a recorded series of frames read back from the reader
- collection from its fourth piece through a repeated piece, from a foreign text, and from a frame of another total
- the payload rebuilt

`web/src/features/structure/useStructureEditor.test.ts` covers:

- a structure edit another tab saves while a module confirmation waits, which the confirmed move keeps
- the containing module named for a chosen course
- the containing module named in a pulled-course confirmation

`web/src/app/readCache.test.ts` covers:

- dataset-scoped reads
- the clear on another dataset identity
- the least-recently-used eviction at capacity with a refreshed recency on a hit

`web/src/app/cachedRead.test.ts` covers:

- a successful feature read reused across a pane remount with one read boundary

`web/src/shared/course/narrowing.test.ts` covers:

- the displayed official course substring contract with FI/EN fallback, hidden names, NFKC, casefolding, no cap, and the activity/name/code/ID order
- the module group rows with programme order, the displayed candidate's fields, the full candidate list, and the sibling match

`web/src/features/prerequisites/route/useMinimumRoute.test.ts` covers:

- the explicit worker calculation behind a ready report
- the cache hit on a repeat click
- the cleared and un-restored visible route
- the discard of obsolete work on an input, readiness, report, dataset, pane, or unmount change
