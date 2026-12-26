# Structure pane

The structure pane hydrates the reports the tree needs, projects one display input, places a waiting study plan, and hosts its drawer.

Its mounted session keeps the placed record in step with the projection, and the pane hosts its dialogs and programme operations.

## The pane's one display projection and placed record

The pane derives one display projection from the official reports and the saved profile edits. It keeps the placed record in step with that projection.

### The display input and the projection

`StructurePane` keeps one display input: the ordered programme identities, the profile edits, the placed content and the serving dataset identity.

A placement record's key is the canonical identity used to look up a report in `content.reports` or a summary in `content.courses`. Its value is the containing node key. A `null` removal record needs no hydration.

Before it builds a forest, the pane checks that the input is complete. Every programme report, every string-placed module report and every string-placed course summary must exist, except a root the server reports in `versionSelectionRequiredIds`.

For a complete input, the pane projects the selected input directly. It calls `buildProgrammeForest` over the reports it holds, and `resolveStructure` with the input's edits and content.

An incomplete input falls back to the last complete input of the same dataset and open profile. With no such input, the pane draws the empty forest.

An effect holds the last complete input and carries its dataset and profile identities. A dataset or profile change therefore never draws the previous forest. A changed selection keeps the previous forest on screen until the new selection's reports arrive. A language change re-projects the held input in the live language.

### The version gate and ambiguity

The version gate and the ambiguity rules decide which version pickers the pane shows.

The same selection key is part of the record's key. The record's writer does nothing while any group needs a version. The gate always holds the server's required-root settlement, and adds the `versionSelectionRequiredIds` of the resolved projection while no study plan is pending. The pane therefore draws every picker from those two facts alone.

The projection collects ambiguity only from selected, unsuppressed references, including notes.

- A defined placement that names another node excludes the whole reference subtree.
- An unchosen option contributes nothing.
- A reset that clears a branch's choices drops that branch.
- A root the server settles as selection-required contributes its own requirement without placement filtering.
- The drawer can offer unselected optional content as a note without requiring its version.

### Module version hand-off

`useModuleVersionHandoff(onPick, inputRef, resetKey)` in `web/src/features/structure/useModuleVersionHandoff.ts` owns the ambiguous hand-off for one lookup surface.

It holds the selected group, the Cancel control ref, direct single-candidate activation or activation of the one policy version of a stored several-version group, and every pick.

- A direct or explicit pick focuses the supplied query field before it hands over, except at phone width.
- Cancel works with focus in the supplied query field when one is there.
- Clearing happens when `resetKey` changes.

`inputRef` is a query ref or `null`. `ModuleStructureHost` passes `null` because its prompt returns focus to the menu trigger.

`ModuleVersionHandoff` in the same folder renders the shared Cancel control and its own candidate buttons with `ModuleVersionLabel` for a non-null group. It takes an optional `returnFocus`. `StructurePane` mounts `ModuleVersionPicker` for its own picker.

Each lookup surface keeps its query, category, target and close ownership by passing its own reset key.

- `ModuleLookupBox` passes `JSON.stringify([open, query])` with its query ref.
- `DrawerSearch` passes `JSON.stringify([open, query, filter, node.key])` with its module callback and its own disabled value.
- `DrawerSearch` focuses its query field before it adds a chosen course, except at phone width. It opens its search on the Tab key's key-up when a keyboard arrival lands in the field.
- Both lookup surfaces omit `ModuleVersionHandoff`'s `returnFocus`, so the hook returns focus to their query field itself.
- Every `LookupVirtualList` caller passes a module-scope key function.
- The version picker memoizes its candidate rows over the catalogue and the group.
- The picker passes no query ref because it has no query field.

### Styles and reflow

`web/src/features/structure/structure.css` owns the tab's layout.

At widths up to 680 pixels, rules under `.structure-tree`, `.structure-root-overlay` and `.sdrawer` do four things:

- release the fixed title area
- let a card take the height its content needs
- clamp a drawer row name to two lines with an ellipsis on a phone
- let tree, picker and drawer names wrap

The same `CourseTile` renders a structure card and a graph course card. `tile.css` and the graph styles supply the graph geometry. The structure scopes apply to the structure surfaces alone.

`useStructureGridReflow` in `web/src/features/structure/useStructureGridReflow.ts` flips structure course cards from their old grid position to their new one. When a drawer width change reflows the grid's columns, it animates the grid height over 320 ms with the shared phone ease.

`useDrawerRowAnchor` in `web/src/features/structure/useDrawerRowAnchor.ts` pins the active row through that reflow. It caps a positive correction at the scroll available above the tree and settles the scroll once the layout stops.

Both read an element's computed translation through `elementTranslation` in `web/src/features/structure/elementTranslation.ts`.

### Course holders

The same complete projection supplies the course holders of the record.

`useStructureSession` owns the one effect that writes them. That effect runs with the selection migration of the same write. It captures the serialized programme list, choices and placements of the render. It refuses while a study plan is pending. It returns null when the stored structure does not match that snapshot, so the next store update renders the input current at that time.

Action-time projections in the editor and the programme mutations stay where they are, because those validate the current state.

## Pane hooks, dialogs and programme operations

The hooks mount one session, host the module menu, compose the pane and carry out its programme operations.

### The structure session

`useStructureSession({ notify })` in `web/src/features/structure/useStructureSession.ts` computes the structure for the open profile and returns it to its caller.

It owns these pieces:

- the profile selectors for the programme list, the edits, the version map, the selection and `pendingPlanImport`
- the `usePlacedContent` hydration
- `useCourseMoveConfirm` with `confirmMoves`
- `useProgrammeActions`
- the held complete input and its projection
- the `courseHolders` persistence effect
- the version-selection gate
- the free courses
- `useStructureEditor`, whose notices go to `notify`

`notify(text, undoable?)` is the editor's success notice. The `undoable` flag marks a notice of an action that recorded an undo step. The Structure tab passes `undo.show` for those and `notice.show` otherwise.

The Structure tab, `ModuleStructureHost` and `CourseHoldersRebuild` each mount their own session. The tab carousel mounts one tab pane at a time, apart from the exiting pane's slide. Their sessions derive the same `courseHolders` value during it.

`CourseHoldersRebuild` in `web/src/features/structure/CourseHoldersRebuild.tsx` renders its session while the open profile's `courseHolders` is `null` and no study plan waits. The session's one writer therefore computes the map of a confirmed import without opening the Structure tab.

### The module structure host

`ModuleStructureHost` in `web/src/features/structure/ModuleStructureHost.tsx` mounts a session after its `wanted` flag is set. It gives `ModuleMenu` its operations through `useModuleStructure()`: `loading`, `error`, `place`, `group`, `addToUnplaced`, `removeFromUnplaced`, `addProgramme` and `removeProgramme`.

`group` returns `null` while a study plan waits for its placement or a structure waits for a version choice. The menu offers no structure action then.

`modulePlace(root, programmeGroupIds, groupId)` in `model.ts` derives the place of a module as `programme`, `unplaced`, `held` with its holder, or `absent`. The forest is indexed once per resolved tree. `moduleGroup` in `narrowing.ts` reads a group index built once per catalogue, so a menu render does no scan.

The host runs none of the tab's pending-plan placement. Its session keeps the placed record in step with the projection the same way the tab does.

`addToUnplaced(group, opener)` and `addProgramme(group, opener)` take the version through `useModuleVersionHandoff` and store the menu trigger as the dialog opener. One local `returnFocus` focuses that opener with `preventScroll`. `ModuleRemoveDialog`, `ModuleVersionHandoff` and `CourseMoveConfirmDialog` use it.

`addToUnplaced` calls `editor.addModule` against the Unplaced studies node. For a module that the plan already holds, the editor's `confirmMoves` question names the place that holds it and offers its reset options. The host asks no separate question. The host replaces the editor's added or moved notice with the module's own wording and the **Unplaced studies** link.

`removeFromUnplaced` runs `useModuleRemoval(editor, resolvedIndex, completedCourseIds)`, the removal decision that `StructureDrawer` also uses. It shows the removal notice only when `deselectRuleModule` reports that the removal was written. `removeProgramme` asks through `ModuleRemoveDialog` and runs the programme delete.

### The pane composition

`web/src/features/structure/StructurePane.tsx` composes the tab from that session:

- The pane reads the ordered programme identities, the choices, the two placement maps, the exact version map and `pendingPlanImport` from its profile selectors.
- `usePlacedContent(courseIds, moduleIds, moduleVersions, allowUnrepresented)` is the one hydration owner. It receives every selected identity and every string course place, every programme identity and every string module place. The programme reports and the placed modules and courses therefore arrive through one effect under one selection identity.
- The **Unplaced studies** drawer merges its loose courses into the resolved holder through `unplacedTarget(node, loose)` before it renders.
- The pane builds the forest from the programme identities when those reports exist.
- While the hydrated content lacks a programme report, the report of a placed module, or the summary of a placed course, the pane holds the last complete programme list, edits and content. That input re-projects in the live language instead of blanking the tree.
- The hold survives a changed exact-version selection, so selecting or deselecting a module keeps the previous forest until the new selection's reports arrive.
- The pane renders the hydration failure and the editor's failure as `ErrorNotice`, so a refused operation reads in the profile language.
- The record's effect runs inside `applyStructure` with the current state. It returns `null` when the stored course holders already equal the projection's. It also returns `null` when the hydrated content lacks a report the identity list needs, which leaves the hydration owner to load it.
- While `pendingPlanImport` is not null, the pane reads with `allowUnrepresented`, writes no course holders, and holds the structure loading state. No editing surface therefore reaches the pre-resolution choice maps.
- The required version pickers render above that loading state.
- The placement effect returns while the server settles a root group of the plan as needing a version selection or the profile holds saved edits.

The picker gate adds the projection's nested requirements only while no plan waits, so a waiting plan is held by its own roots alone.

The pane reads `pendingImportBlocked` from the profile as its own selector. A restored profile that holds saved choices or places beside a waiting plan draws neither skeleton nor tree, hides the required pickers, and shows one `error-notice` status line with the shared wording. The resolver returns null for the same hold, so a render that has not caught up to a restored write places nothing.

One effect captures the current profile identity, refreshes the saved envelope and returns when that identity moved. It resolves the pending plan from the callback's own state inside `applyStructure`, and holds the returned issues in one transient notice. A failure renders its `ErrorNotice`, leaves the pending record in place and applies nothing.

`ImportNotice({ issues, onDismiss })` renders the issues of one placement as an animated shell above the tree, each with its localized reason and its code or name. It is visible until it is dismissed or unmounted.

The Add row slot holds `AddProgrammeRow`. While the ordered programme list is empty, that slot also mounts `<ProfileTransfer store={store} importOnly />` inside `.structure-empty-import`. The empty tab then offers the same file picker, one read through the configured formats, conditional script copy, the export list, format and script help and the profile, whole-state and plan confirmations as the profile menu.

### Programme operations

`useProgrammeActions(content, extend, confirmMoves, contentDatasetIdentity, contentSelectionKey)` owns the Add and Replace operations. It:

- captures the profile identity, the programme list and the content selection key
- builds the prospective version map from the refreshed stored map plus its picked exact id
- reads through the shared `readProspectiveStructure` owner described below
- awaits the chosen reports
- refreshes the saved envelope
- refuses an incompatible list, profile or selection
- calls `changeProgrammes` with the prospective map and the whole placed content

`moves(operation)` reads a `ProgrammeMovePreview` through the operation's own report. That preview holds:

- the holder identity
- the prospective version map
- the pulled courses and modules of the operation, together with the node that displays its holder through `displayedPlace`

Add asks for the move confirmation first when any of them exists. After the answer, it refreshes the captured profile and programme list again, so an Add whose list changed while it waited is refused before the write.

`run(operation, removeCompletedCourses = false, pull = true, confirmedVersions?)` writes the `pull` mode its caller answered. An Add whose own confirmation answered `keep` writes with `pull = false`. An Add that promotes a displayed module passes the reset mode its confirmation answered. A reset that returns courses asks again before the write. Reset and Delete use the loaded content through the same call.

### The editor mutations

`useStructureEditor` owns the mutations.

`commit(updateEdits, ctx, removed = [], nextProgrammes?, moduleVersions?, complete?)` derives the next edits from the current state inside `applyStructure`. It resolves the current forest from the current programme list. It writes either the supplied prospective version map or the current one, without the entries of the groups the final projection does not render.

When the caller supplies `nextProgrammes`, `commit` resolves the projection from the ordered programme list that `nextProgrammes` returns. An operation that takes an identity out of that list therefore writes the reduced list together with its edits.

`commit` requires the target of a node-key action to be present in the current resolved forest. It raises `Structure target is unavailable` when it is not.

`forgetRemovedModuleVersions(versions, before, after)` in `web/src/features/structure/moduleVersions.ts` is that one pruning helper. It collects the group identities of each tree's module nodes. It drops only the entries of groups the before tree rendered and the after tree does not.

Each mutation below records one undo step. `commit` runs under the step its caller opens. `resetNode` runs under the reset notice's text. The labels are:

- **Course placement in the structure**
- **Course move in the structure**
- **Course removal from the structure**
- **Module removal from the structure**
- the existing reset and completion notices

`selectVersion` records **Module version choice**. `useProgrammeActions.run` records **Added {name} as a programme**, **Programme replaced**, **Programme reset to its official contents** or **Removed {name} from the programmes** from the operation kind.

`choose` writes the next choices through `nextChoices`.

`addCourse` extends the placed content with the summary and places the course. It reports `Already in this module`, or `Already in this programme` at a programme-worded destination, when the course already sits there.

`selectRuleCourse` writes the options of the choice path and then the place. It checks the target after those options are chosen, so a course inside a choice nested in an option is placed by that same click.

`addCourse`, `placeRuleCourse` and the cross-holder branch of `dropCourse` pass their displayed holder key through `officialPlacementTarget`. A string course place therefore names the exact official containing node when the target holds such an entry.

`toggleRuleCourseCompleted` places the course when it has no place and then toggles the completion. The drawer therefore completes an unselected course in its own rule without the **Mark completed?** question that the shared course menu and the graph ask.

`deselectRuleCourse(course, removeCompletion)` takes the place away and names the identity in `removedCourseIds` only when the completion goes with it. A loose completed course whose completion is kept returns without a change.

`hasNodeEdits(node)` reads the open profile's structure from the store, derives the forest and answers `hasScopedEdits(forest, current, content, node.key, current.courseOrder)`. The drawer asks before a removal when the current contents or the displayed card order differ from the contents its own place draws with its own official defaults.

`resetPulls(node)` reads the same stored structure and answers `officialPulls` for that node. The drawer therefore asks about the courses and modules one reset returns before it writes.

`resetNode(node, removeCompletedCourses = false, pull = true)` resets one scope. It calls `resetUnplaced` for the bucket. For any other node it writes a full change through `applyStructure`, so its scoped edits and its completion clearing both come from the same current profile state inside the callback.

- **Reset** writes the ordinary change. **Reset all** returns `resetCompletionChange` in every state, so a scope that holds only completions and no change clears them.
- It restores the scope through `restoreScopeContents` with its `pull` flag.
- It then keeps the courses the node held through placements, through `clearedScopePlacements`.
- It prunes the version map with `forgetRemovedModuleVersions` against the tree the callback resolved before the reset and the final projection. A removed optional module loses its entry, while the reset holder and every other rendered group keep theirs.
- Its notice reads `Programme reset to its official contents` or `Module reset to its official contents` from the wording kind of its target.
- `commit` is the owner of every other editor mutation.

### Module placement preparation

`modulePlacement(current, ctx, module, targetKey, item, pull = true, reset?)` is the pure preparation of one module operation.

- An official selection extends the choices along the item's choice path first. A searched addition keeps them.
- A destination inside the module identity itself raises `A module cannot be added inside itself`.
- A target the candidate forest lacks raises `Structure target is unavailable`.

The result holds:

- the placement edits
- the pulled courses and modules
- the pulled module identities the ordered programme list renders
- the courses and modules a reset would return, read at the moved module's own new place
- the reset actions that state allows
- the source and destination node keys
- the visible source node
- `moveKey`

The tree that the choice extension has not reached decides whether it renders the module before the operation.

| If that tree | Effect |
|---|---|
| Does not render the module | The module adopts its scope's official defaults. |
| Renders the module | The module moves with its whole subtree, and its node of that tree supplies the source of the move. |

The source node is the node whose displayed children render the module identity. It is found through `displayContents`. It counts as a module move when it is a programme, module or forest-wrapper node other than the destination. A module held by **Unplaced studies** and a module the destination already renders therefore move without a module sentence.

Destination resolution is read from the forest whose ordered programme list omits the module identity. A module that list holds therefore renders at the destination node and holds no entry at the programme level. Its source can therefore be the forest wrapper. That wrapper's node kind is `group`, for which `modulePlaceText` answers **the programme list** instead of `resolvedNodeLabel`.

`pull` reaches the adoption. `moveKey` is a transient serialization of:

- the source node key
- the node key the module itself renders at
- the pulled course and module identities with the node keys they leave, sorted by identity

### Finishing a module placement

`finishModulePlacement(module, targetKey, item, ctx, controller, profileId, programmes, operationDatasetIdentity, moduleVersions, baseSelectionKey)` confirms and applies one module operation on the current structure.

It refreshes the saved envelope and returns without a write when the open profile differs from the captured identity. A different programme list raises `Structure programmes changed while adding a module`. A searched addition whose target already renders the module reports `Already in this module`, or `Already in this programme` at a programme-worded destination, and returns.

It asks `confirmMoves` once when the preview has a module source or a nonempty course or module pull list. It reads the answer as the `pull` mode the write applies.

It honors the abort signal after the answer, and refreshes the envelope again against the captured selection key. It reads the hydration owner's current in-memory content through `extend({ datasetIdentity: operationDatasetIdentity, reports: ctx.reports, moduleVersions })`.

It then calls `commit` with that content, the prospective version map and a callback that verifies the programme list and recomputes the placement. The call also carries a `nextProgrammes` factory. That factory returns the captured ordered programme list without the module identity and without each pulled module that list renders, so a module that list holds leaves it as that write lands.

A recomputed `moveKey` other than the authorized one raises `Structure moves changed while confirming a module` before the write. A change another tab saved while the question waited therefore reaches the next structure, and an incompatible one writes nothing.

The added-module notice with its moved-course count follows a successful commit. A kept course is not reported as moved.

### Module entry points

`addModule` reads the module report into the placed content and then delegates to it. `selectRuleModule` delegates with its rule item and the owner key of that item. Both entry points share one placement, one confirmation and one write.

`placeModuleWithCourses` normalizes that displayed destination through `officialPlacementTarget` before it places the module. A returned module therefore records its exact official containing key.

`runModuleOperation(source, targetKey, item)` holds the lifecycle both module entry points share. It:

- aborts the previous operation
- captures the profile identity and the ordered programme list from the store
- sets the pending module identity and clears the visible error
- reads the placed content through the source preparation or uses the supplied content
- clears the pending identity in its cleanup

A failure reaches the editor error state unless the operation was aborted or the open profile changed.

### Programme menu and dialogs

`ProgrammeMenu` renders the row menu.

`ProgrammeConfirmDialog` renders the replacement-only named confirmation. It retains the replacement, its name, the displayed place and the completion presence that the question opened with through the closing animation. [Replacing, resetting and deleting a programme](/docs/frontend/structure-editor.md#adding-replacing-and-deleting-a-programme) states the question, its actions and the outcome for the replaced programme. The dialog passes `true` to `onConfirm` from **Pull** and **Replace**, and `false` from **Keep**.

`ModuleRemoveDialog` is the shared compact owner of a programme or module removal question and of the shared reset question. Its required `operation` prop of `remove` or `reset` selects the removal or the reset presentation. Its required `holderKind` prop of `programme` or `module` selects the nouns of the title and of the description. [Deselecting a course or a module](/docs/frontend/structure-editor.md#deselecting-a-course-or-a-module) and [Resetting a part](/docs/frontend/structure-editor.md#resetting-a-part) state the questions, their actions and their outcomes.

The description is chosen from the operation, the holder nouns and the completion presence. It retains the name, the completion presence, the operation and the holder kind that the question opened with through the closing animation.

`CourseMoveConfirmDialog` renders one `CourseMoveRequest` and answers through `CourseMoveAnswer`.

| Answer | Meaning |
|---|---|
| `true` | The pulled courses and modules move in. |
| `"keep"` | The operation applies with each listed item left where the tree shows it. |
| `"reset"` and `"reset-all"` | A moved module restores its official contents with completions kept or cleared. |
| `false` | A canceled operation that writes nothing. |

The request's `resetOptions` states which of the two reset actions the moved module's own state allows.

A request that carries a pull list resolves `true` and `"keep"`. A request without a list resolves `true` from its single move action.

[The addition and move confirmations](/docs/frontend/structure-editor.md#shared-courses-and-the-addition-that-wins) state the question, its actions and the place its `moduleFrom` formatter names.

`AddProgrammeRow` renders the row that starts one.

### The structure drawer

`StructureDrawer` renders the added-course section and the added-module section as one animated shell each with an `AnimatePresence` list. A removed course or module therefore animates out and the empty section collapses instead of vanishing. A section stays mounted while its last row leaves. Both follow the shared transition, which changes at once under reduced motion.

The drawer keeps its displayed closing target in component state. It clears it on the drawer's own transform transition end, and clears it directly when reduced motion is on.

A target change while the drawer is open fades the current header and body out, then brings the new ones in from 8 pixels below over 0.26 seconds per phase. The outer drawer frame stays in place, the new body starts at its top, and the search closes. Reduced motion swaps the content at once.

When a module row's current contents differ from the contents its own place draws with its own official defaults, or its module holds completed courses, the drawer removes it through `ModuleRemoveDialog`.

Its ordinary choice calls `deselectRuleModule` without removal identities. Its destructive choice passes the completed identities as the removal list.

[Deselecting a course or a module](/docs/frontend/structure-editor.md#deselecting-a-course-or-a-module) states both outcomes.

A row whose placement gives it its own official contents, the courses that placement pulled out of another holder included, and that holds no completion removes at once.

The drawer's reset preserves the pending target and its opener. It opens that same component at every press for a programme or module with `operation="reset"` and the wording kind of the pending target. It calls `resetNode` with `false` for the ordinary reset and `true` for the destructive reset. [Resetting a part](/docs/frontend/structure-editor.md#resetting-a-part) states the question, its actions and both outcomes.

A reset whose `resetPulls` list is not empty asks a second time through the same `CourseMoveConfirmDialog`. Its answer decides the `pull` mode: `"keep"` and `true` run the reset with that mode, and `false` writes nothing. A scope that holds no completed course and returns a course asks through that pull question alone.

The drawer's reset and removal completion presence reads the resolved subtree of the pending target against the live completion selector. `ConfirmDialog` from `web/src/shared/ConfirmDialog.tsx` appears when `courseHome` names another node. When it does not, the move runs at once, which covers a move out of **Unplaced studies**.

`CompletedCourseDeselectDialog` appears for a completed course. It receives the course code and the drawer's `unplaced` value, which selects between the two outcomes that [Deselecting a course or a module](/docs/frontend/structure-editor.md#deselecting-a-course-or-a-module) states.

The drawer reads `editor` through a ref, so a formatter created at click time uses the live `courseHome`. A rule row's module option and the drawer search's module result call `selectRuleModule` and `addModule`. Their own confirmation covers the module move and the courses an addition pulls.

A selection closes the search at once and clears its query. The category row collapses on the shared curve, so the drawer content moves up instead of jumping.

`StructureDrawer` orders its separate added-course and **Unplaced studies** list with `orderCourses` over the saved card order. Its official rule rows and lookup results keep their source and lookup order, and they are not draggable.

### The course drag

`useCourseDrag({ treeRef, holders, enabled, inputKey, onDrop })` in `web/src/features/structure/useCourseDrag.ts` owns the one transient course drag.

`StructurePane` passes:

- the stable `.structure-tree` ref
- the displayed holders in depth-first order
- whether the complete hydration can write
- one transient input key over the hydrated identity and the saved structure and selection
- `editor.dropCourse` as `onDrop`

`StructureNodeRow` spreads `drag.cardProps(courseId)` on the course wrapper. It registers `data-structure-holder`, `data-structure-header`, `data-structure-grid` and `data-structure-course`, which are the hook's measurement and hit-test registration.

A primary mouse or pen contact starts on the tile trigger. It arms the drag after a 50-millisecond stationary hold and begins the gesture after 4 CSS pixels of travel. Travel over 8 CSS pixels before that hold cancels the press. Document listeners follow it after the source card's lifted rendering.

A touch contact starts after a stationary 250-millisecond hold. Travel over 8 CSS pixels cancels the candidate. Movement inside that tolerance keeps the contact coordinate that the lift reads, so the lifted copy stays at the captured source rectangle.

After the lift, its non-passive move, end and cancel listeners sit on the document in the capture phase. The gesture therefore outlives the hidden source card and native panning is suppressed only for the active drag.

One document-level capture listener cancels a pending or active touch when a second contact appears anywhere. One cleanup removes the gesture's document pointer handlers, document touch handlers, timer and scroll frame on every exit. Escape, blur, loss of the contact, a changed input key, a disabled surface and unmount cancel it. A successful release calls `onDrop` once and publishes `completedDrop`.

The hook captures the card rectangle, contact offset and size. It adds `course-dragging` to the document body. It captures each open holder grid's direct cards in displayed order before the source leaves the flow.

Its targeting rectangle is the card's transformed visual footprint: the raw layout rectangle shifted upward by the shared lift and enlarged by the shared scale around its center. Each card is stored in the grid's own layout coordinates.

A grid that a target reveals is captured once in its source-included, ghost-excluded arrangement, so no pointer frame measures the flow again.

The hit test targets the displayed holder by the greatest positive intersection of the lifted visual rectangle with its own grid and header regions. Nested holders compare their direct regions. A tie keeps the target in force or the earlier displayed holder. The hit test reads the live direct grid and header viewport rectangles on every update.

Within the chosen holder, the cached cells translate through that grid's live viewport origin. The cell of greatest positive intersection with the lifted visual rectangle wins. The fallback rules are:

- An exact tie keeps the current logical index or the earlier displayed cell.
- A rectangle that overlaps none takes the nearest cell center.
- A rectangle below the final logical row appends whatever its horizontal position.

A collapsed holder's row header appends and holds that append through its reveal. A cancel or a move to another holder restores the disclosure state the holder had. Every empty holder is reached through its own live header.

A holder whose only direct course is the lifted one reserves that hidden card's height. A targeted holder draws the dashed ghost at the lifted size, which makes its grid usable, and the ghost adds space in the target alone. A pickup changes no other holder's body height or disclosure state.

The chosen logical index converts to the same index in the source-excluded identity list, where the end appends. A target is published only when its holder or insertion anchor changes, including a transition to no target.

The source's `.tab-pane` suppresses scroll anchoring while `course-dragging` is set. Its autoscroll band starts 56 pixels inside the pane and saturates outward over the adjacent header or footer to the viewport edge. The band's horizontal bound is the pane's horizontal span, and its effective bottom edge is the visible phone bar top.

The one frame loop starts on the first active contact movement away from the lift coordinate. A stationary hold, including one inside an edge band, therefore never scrolls. Once started, the loop keeps the pane scroll monotonic at a fixed edge contact. Each scroll step re-hit-tests with the lifted rectangle while the lifted copy stays under the contact in viewport coordinates.

`StructurePane` renders the lifted copy through `createPortal` into `document.body` as `.structure-course-lifted structure-tree`. It is fixed at the captured layout rectangle and size with the shared upward translation and scale around its center, and with `pointer-events: none`, `aria-hidden` and `inert`.

The row draws a dashed `.structure-course-ghost` at the insertion anchor while it omits the source card's copy. An accepted `completedDrop` carries the released transformed visual rectangle, its course identity and a sequence. It reveals its accepted holder synchronously.

The lifted copy stays until the destination holds one measured slot. The destination then takes the rectangle, asks the hook to clear it through `consumeDrop(sequence)`, and settles the card from that rectangle to its final slot through the shared Framer Motion owner.

The destination starts at the released rectangle's position and scale, and animates both to its own slot. Surrounding cards and module rows keep their own motion, while reduced motion places the card in its final slot at once.

`consumeDrop` clears the rectangle alone, so the completed event keeps its course, sequence and destination. The accepted holder stays revealed and open.

Starting another gesture, an external input change or a disabled surface discards the completed event and stops a local settle that has started, whether or not the destination has consumed the rectangle. The input change of the accepted write itself keeps the event.

Unmounting the pane cancels the gesture with its document listeners, timer and scroll frame, and stops any local settle.

### Add-all actions and pickers

`useFreeChoiceAdd` binds the shared selected-set writer to the add-all actions of the route panel and the module course list. It reads the count the current saved envelope gained. Its `add` shows one notice whose text is the singular, plural or zero message.

The write is one undo step whose label is that same text, so its notice carries **Undo**. A notice that added courses links its **Unplaced studies** words to the list. The zero message carries no link and records no step. The course menu adds a single course through its own one-course notice instead.

`revealUnplacedStudies` in `web/src/features/structure/reveal.ts` opens the tab and scrolls the Unplaced studies row to the top of the pane. It waits for the tree when the row is not rendered.

The notice provider, the stack and the placement above a bottom overlay or the route control are described in [Shared interface components](/docs/frontend/shared-interface.md#notices). The `ErrorNotice` of a failed action sits beside the stack, and no component holds a second notice state.

`PickerOverlay` renders its scrim beside the picker and wraps the picker alone in the optional `anchorClassName` wrapper. Its optional `cardClassName` adds a class to the picker card for a surface that owns its own height, as the expanded basis and member lists pass `expanded-list-picker`. Its `actions` slot places controls in the picker header beside the close button, as the module member list's **Add all module courses to structure** does.

Every picker header's eyebrow label and **Close** sit in a header row with vertically centered alignment. The eyebrow carries a 16 px line height so its line box is not clipped. Without actions, that header is one centered row at desktop and phone widths. When `actions` is set, the header takes `has-actions`.

| Width | Header layout with actions |
|---|---|
| Desktop | The eyebrow and the actions with **Close** share one centered row. |
| Phone | The header stacks the action row above the eyebrow, puts the actions on the left and **Close** on the right, and wraps the eyebrow in full beneath that row. |

Escape closes the picker unless a child consumes the key first. The custom basis search does that while its query has text.

`StructurePane` renders `PickerOverlay` directly inside `.structure-root-overlay`. That overlay spans the whole pane from its top edge, so the scrim covers every row of the tree, the pane's padding and the strip above the first row.

It passes `.structure-root-anchor`, a sticky zero-height element inside the overlay's inline padding that is the picker's containing block. The picker therefore holds one place in the visible tab area whatever the scroll position of the pane. While a structure drawer is open, the anchor narrows to the drawer-aware width and stays centered, so the picker follows the state of the drawer.

A pointer press inside an open dialog and the Escape key of an open dialog belong to that dialog. The **Add programme** picker therefore stays open for the next pick.

### Focus restoration

Structure focus restoration uses `preventScroll: true` for its picker openers, drawer dialogs, programme menu and module-version hand-off. A module change therefore never scrolls the tree to a control that moved or disappeared.

## Request handling

The pane reads the reports and summaries the tree lacks in batches, scoped to the serving dataset identity and the exact selection.

### Hydration and the selection key

`usePlacedContent` reads the missing summaries once through `readCachedCourseSummaries` and every missing module report once through `readCachedStudyStructures`. The hydration owner therefore never sends one request per identity. Its hydrated state carries the serving dataset identity and the exact selection key.

A render whose state belongs to another identity or key shows an empty view and reads the missing inputs once under that identity and key. The effect is keyed on the serialized identity lists, the mode, the exact selection map and that observed identity.

It drops a settled result whose controller was aborted and aborts the controller on cleanup. A change to either list, a change of mode, a change of the selection map and an unmount therefore cancel the pending read.

It throws `Requested course summary is missing` when the read omits a requested identity in the ordinary mode. In the pending mode it records that identity as unavailable.

The structure response's `unavailable_root_group_ids` become unavailable modules in the pending mode alone. Its `version_selection_required` identities become the separate required-root settlements that the picker gate reads. Recorded identities count as settled for the request, so its `loading` finishes. Both settled lists clear when the selection key changes.

### Extending and reading content

`extend({ datasetIdentity, courses?, reports?, moduleVersions? })` requires the extension's identity to equal the cache identity and reports to carry their prospective selection map.

It merges onto held content only when that content carries the same identity and selection key. It merges the courses a supplied report already carries into the same content map. It installs the merged result as live hydration only for the live selection key. When a summary read and a structure read return different identities, the hook fails with one dataset-changed error and updates nothing.

`readProspectiveStructure({ cache, content, contentDatasetIdentity, contentSelectionKey, extend, state, groupId, moduleVersions, operationDatasetIdentity, signal })` in `web/src/features/structure/structureReads.ts` is the one prospective-read owner for the programme operations and the searched module addition.

It derives the requested roots through `structureRootGroupIds`. It reuses the supplied content only when its dataset identity, its selection identity and every requested root match. Otherwise it reads the whole requested set once through `readCachedStudyStructures`. A read:

- rejects cancellation through `cancellationError`
- accepts the operation identity
- refuses a missing or selection-required candidate with `Programme is unavailable`
- returns the extended content beside that candidate's report

The caller keeps its stored-conflict check and its operation lifecycle, and returns without a write when the signal is aborted. `useProgrammeActions` and `useStructureEditor` also receive the dataset identity and the selection key of the supplied content, so a held report answers an operation only while both are current.

### Conflicts and failure messages

`addModule` merges the read report into the placed content. `selectRuleModule` uses the report the open rule tree already carries.

Both module operations refresh the saved envelope with `store.refreshFromStorage()`. They return without a write when the refreshed current profile differs from the captured identity. They throw `Structure programmes changed while adding a module` when the refreshed programme list differs from the captured one. They throw `Structure version selection changed while adding a module` when the refreshed version map differs from the captured selection key.

The loaded branch of a module operation reports a changed serving dataset with `The serving dataset changed during the read`. It reports a changed selection with the version-selection message, so the two failures stay distinct. A changed programme list never reaches a different forest.

The move confirmation waits between two such refreshes. The write recomputes the placement inside `applyStructure` from the current profile state. A recomputed move identity other than the confirmed one throws `Structure moves changed while confirming a module` without a write.

`modulePlacement` throws `A module cannot be added inside itself` when the destination sits inside the module.

`errorPresentation` maps these messages, and the projection and resolution messages, to `UI_TEXT` keys. Each failure therefore reads in the profile language.

## Where a change belongs

- A drawer row or dialog to add belongs in `StructureDrawer` with its own component beside it. An editor operation to add belongs in `useStructureEditor`.
- Every scoped mutation derives its next edits from the current state inside `applyStructure`, through `commit` or through the full change a reset builds, so no edit reaches a stale projection.
- A mutation of the plan of the open profile records its step through `store.recordStep` and shows its notice through `notify(text, true)`. The two automatic `applyStructure` effects write no step.
- The structure card reflow belongs in `useStructureGridReflow`, the active-row pin in `useDrawerRowAnchor`, and the shared computed-translation read in `elementTranslation`.

## Tests

`web/src/features/structure/useStructureEditor.test.ts` covers:

- a structure edit another tab saves while a module confirmation waits, which the confirmed move keeps
- the containing module named for a chosen course
- the containing module named in a pulled-course confirmation
- a dragged course moving between displayed holders and returning to its selected choice's official key without a question
- a chosen course returning through normal placement
- a same-holder reorder that writes no placement
- an activated drag canceled by Escape, a changed input key, a disabled surface, window blur or unmount without a write

`web/src/features/structure/ModuleLookupBox.test.ts` covers the module version hand-off, which writes only an explicitly selected version and picks the one policy version of a group that stores several at once.

`web/src/features/structure/structureReads.test.ts` covers structure reports kept separate for different module selections, with a repeated selection reusing its own report.
