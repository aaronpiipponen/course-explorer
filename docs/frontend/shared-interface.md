# Shared interface components

The shared components provide the help drawer, notices, dialogs, disclosure and pane motion, the phone sheet, the credit slider, filter dropdown, scrollbar, brand mark, assumed-credit caption and course menu.

## Help and the help drawer

`HelpTip` in `web/src/shared/HelpTip.tsx` renders the **?** button and the side drawer that explains one screen's options. A caller passes the drawer title, the trigger's accessible name through `explain`, one `HelpSection` per explained group, and optional `onOpenChange` and `keepOpenOnOutside` callbacks. The structure drawer keeps itself open when its `keepOpenOnOutside` check reports that the press landed inside the structure tree, so a desktop course drag can start there.

The trigger is a `.help-tip` button with `aria-expanded`. The drawer is one Radix dialog with `modal={false}`, so the page behind it accepts ordinary input. Its header holds the title and the **Close** control, and its `.help-body` scrolls with the shared thin accent scrollbar. Each section renders a linked H3 heading over a body of short paragraphs, with the `help.css` section dividers and `.help-tag` spans. `usePhoneTabsOnClose(open)` restores the phone bottom bar when the drawer closes.

`HelpLink` renders one in-tab link inside a heading or a sentence. The link stays in the same browser tab. `HelpTip.test.ts` proves that a heading link and a body link render inside the drawer in their owner element.

`uiNodes(language, key, values)` in `web/src/shared/wording.ts` splits one wording entry at its `{name}` placeholders and returns the non-empty text segments with the supplied nodes between them in order. `useWording` exposes it as `tn(key, values)`, and each linked help sentence uses one wording entry through `tn`.

## Notices

`web/src/shared/noticeContext.ts` holds the notice types and the two contexts. The types are:

- `NoticeAction` is an optional button with a localized label and a run function, and `NoticeLink` is one phrase inside the message with the same pair.
- `NoticeOptions` carries a stable `key`, a `persistent` flag and a `link`.
- `NoticeApi` exposes `show(text, action?, options?)`, `dismiss(key)` and `clearAction(key)`. `text` is a `(language) => string` formatter, so one notice reads in the profile language at render time.
- `dismiss` removes the notice that carries one key. `clearAction` clears the action of the visible notice that carries one key while keeping its words, identity and timer.

`useNotice` reads the API and raises `Notice provider is missing` when no provider is mounted.

`NoticeProvider` in `NoticeProvider.tsx` owns the list, the identity counter and the timers. It records the tab that showed the notice from `getActiveTab()` at `show` time. Every distinct `show` adds a notice at the top of the stack with its own timer, and no count or height cap drops a notice. A transient notice closes after 2200 milliseconds.

A notice shown with a key that a visible notice already carries updates that notice in place and keeps its identity, so its running lifetime does not restart. `clearAction` clears the action of the visible notice with that key and keeps its words and timer. A persistent notice carries no timer, and `dismiss` clears it by key.

`NoticeStack` in `NoticeStack.tsx` renders the notices of its own tab newest first in one `.toast-stack`. Each row animates its height and opacity. A message whose text changes fades the old words out, resizes the pill, and fades the incoming words in.

A row clips its content while its height animates and releases that clip when it rests, so its border is drawn whole at fractional device scales. A linked phrase appears as a `.toast-link` button inside the words, and an action appears beside them as a `.toast-action` button. Each action and each linked phrase runs inside `useAction`, so a navigation failure reaches `ErrorNotice`.

The stack measures its place against the bottom surfaces of the phone shell: the course, programme and profile menus, the phone sheets and any open menu, plus the pane's `.route-stack` and `.routebox`. A surface that appears or leaves hands over through the shared rise, and a surface that animates its own height is followed frame by frame.

The stack sits above a scrim at `z-index` 40 and above an open picker, an open help drawer or a full-screen panel at 50, and it rides the tab slide of the pane that owns it. A stack that is leaving with its tab is `inert` and hidden from assistive technology.

`useUndo` in `web/src/shared/useUndo.ts` is the one owner of the undoable notice and of the undo it runs. Its `show(text, options?)` passes the notice API one stable action whose label is **Undo** and whose run is its `undo`, and keys each covered notice by `undoNoticeKey(revision)` for the history revision at that action. No notice outside this hook passes an action. Each covered notice keeps its own timer.

Its `undo()` dismisses the covered notice of the current revision, calls `store.undo()`, and shows one of three results: **Undone: {action}** from the step's label, **Nothing was undone: the plan changed in another browser tab** for a refused undo, or nothing for an empty history. Both result notices keep the 2200-millisecond lifetime, carry no action and no key, and stack with their own timers.

`UndoShortcut` in `web/src/app/UndoShortcut.tsx` renders an `ErrorNotice` when an undo write is refused and nothing otherwise. `App` mounts it directly after `TabCarousel` inside `NoticeProvider`. It holds one window `keydown` listener that acts only on `z` with exactly one of Ctrl and Meta held, with Shift and Alt unheld.

It ignores the key inside an `INPUT`, `TEXTAREA`, `SELECT` or content-editable element, while the body carries the `course-dragging` class, and while any `UNDO_BLOCKING_SELECTORS` matches: a modal dialog's scrim, a pane-covering picker or a phone sheet. It calls `preventDefault` and the undo only while the history holds a step, so the browser's own undo applies otherwise.

Its store subscription clears the action of the previous revision's covered notice with `clearAction` on every history revision change. Only the newest covered notice therefore carries a valid **Undo**, while earlier covered notices keep their words and timers.

`App` mounts `NoticeProvider` around the app shell with the current profile identity as its key, so a profile switch clears the list. `CourseMenu.test.ts` mounts the provider and the stack and proves that the menu's removal notice reaches the stack with the course code and carries the **Undo** action.

## Height and disclosure

`AnimatedHeight` in `AnimatedHeight.tsx` renders `.animated-height` around one content block and sets its height from the content's measured `offsetHeight`. A `ResizeObserver` reports each following measurement, and the CSS height transition runs over 0.3 seconds. The first measurement applies without animation because no earlier pixel height exists. The optional `animateKey` animates the height only when that value changes, and other content changes apply at once. The picker result areas and the feedback page use it.

`Disclosure` in `Disclosure.tsx` renders `.disclosure` with a `.panelclip` child and animates `grid-template-rows` between `0fr` and `1fr` over the shared phone rise of 240 milliseconds. A closed disclosure is `inert`. The component marks an open or close change as animating and clears that flag when the `grid-template-rows` transition ends, because a suppressed transition fires no event.

With reduced motion the flag clears at once and the panel takes its final height. `disclosure.css` releases the clip of a settled open panel so its content can overflow.

## The phone sheet

`PhoneSheet` in `PhoneSheet.tsx` renders one bottom sheet above the phone tab bar through a portal into `document.body`, so the fixed surface is independent of the tab pane's transform. Nothing renders while the sheet is closed.

The sheet carries a scrim that closes it on a press and a `.phone-sheet` section with `role="dialog"` and the title as its accessible name. Its header holds the title and the **Close** control. The sheet owns one document Escape listener and closes unless a nested layer handled the key first.

`onClose(reason)` distinguishes a leaving pane (`"leave"`) from a dismissal (`"dismiss"`). The caller restores its trigger's focus on a dismissal, and a leaving sheet calls no focus return. `usePhoneTabsOnClose` restores the bottom bar, and `usePhoneSurfaceClosing` marks the body as closing for one 240-millisecond rise, so the notice stack makes room back in step. `.phone-option` groups the sheet's titled options.

`web/src/shared/phoneMotion.ts` holds the shared values: `PHONE_RISE_SECONDS` 0.24, `PHONE_RISE_EASE` as `cubic-bezier(0.22, 0.8, 0.2, 1)`, `SWITCH_SECONDS` 0.32, the closing class and its reader.

## The filter controls

`CreditRangeSlider` in `web/src/shared/CreditRangeSlider.tsx` renders one labeled credit range with two native range inputs, one for the minimum and one for the maximum. The low handle is capped at the high value and the high handle is floored at the low value, so the pair never crosses. Both handles are in the tab order and respond to the arrow keys, their accessible names are **Minimum credits** and **Maximum credits**, and the visible head names the control and the current range.

The caller supplies the track's ends, its step and the pair. It receives the moving pair through `onChange` while a handle moves and the released pair through `onCommit` when a handle is released, a key is lifted or a handle loses focus. When both handles meet at the right end, the minimum input carries the `front-handle` class and paints above the maximum. In every other state the maximum input paints above the minimum.

`FilterDropdown` in `web/src/shared/FilterDropdown.tsx` renders one labeled dropdown whose trigger is joined to its label through `useId`. Its options open in the shared course menu styling, and the selected option is marked. The caller supplies the label, the current value and the options, and the empty value is the caller's **Any** entry. The trigger opens through `useMenuTap`, as the feedback select and the programme menu do, so a drag that starts on it scrolls the page and a tap on an open menu's trigger closes it.

`ModuleTypeSwitch` in `web/src/shared/module/ModuleTypeSwitch.tsx` shows the module type choice as one `OptionSwitch` over the supplied types and **Any**. Options follow `MODULE_TYPE_CHOICE_ORDER`, with **Any** last by default and first with `anyFirst`. Its short labels are **Module**, **Programme** and **Grouping**, and under `phone` **Any** reads **Any** in English and **Kaikki** in Finnish. `OptionSwitch` renders one measured `.activity-switch` over its labels and accepts an optional `title` set on every option button.

`filter-controls.css` holds the shared slider, dropdown, filter menu, caption and focus styles. `.filter-select-label`, `.filter-cell-label` and `.phone-option-title` share one caption style. The course and module filter lists of the Search tab use the shared slider, dropdown and switch controls.

`FilterPanel` in `web/src/features/search/FilterPanel.tsx` renders one side's fixed filter list over the served options, with its course and module cells, year and type controls and coverage basis. `CreditFilterCell` in `web/src/features/search/CreditFilterCell.tsx` binds one side's stored credit pair to `CreditRangeSlider`. `FilterButton` in `web/src/features/search/FilterButton.tsx` renders one filter disclosure button with its set-filter count, as a labeled button on a desktop viewport and a sliders mark on a phone.

`emptyResultsText` in `web/src/shared/emptyResults.ts` returns the empty-results sentence that names the narrowing filters through `Intl.ListFormat`. `SearchResults`, `DiscoverResults` and `DiscoverModuleList` call it.

## Tab panes and their slide

`web/src/app/tabSlide.ts` holds the one horizontal slide. A `TabDirection` is `-1` or `1`. `tabSlideVariants(reducedMotion)` moves a pane from `travel * 100vw` to zero and out to `-travel * 100vw`, and `tabSlideTransition` runs it over 0.65 seconds with the shared ease. With reduced motion every variant is zero and the duration is zero.

`AnimatedTabPane` renders one `motion.section` with the `tab-pane` class. A pane that is not present also carries `exiting`, `aria-hidden` and `inert`, so it takes no input and is hidden from assistive technology while it moves. The component publishes `PaneSlideContext` as true while the pane is leaving or animating.

`web/src/app/paneSlide.ts` exports that context. A component that would animate its own arrival, position or meter holds that motion while the context is true, so nothing inside a traveling pane moves at its own speed. Its consumers are the Discover result row and meter, the structure node row, the structure drawer, the add-programme row, `CustomBasisEditor` and `PhoneSheet`.

## Dialogs

`Dialog` in `web/src/shared/Dialog.tsx` is the one frame of every dialog in the web app. It renders the scrim, the panel in its `compact` or `wide` size, the title, an optional eyebrow and description, the body and the footer.

The footer holds the dismiss button, then each action in the order the caller gives. Every dialog uses the same footer: the dismiss button at the left edge and the actions together at the right, with the last actions wrapping onto a further line when they do not fit.

Escape, a press on the scrim and the dismiss button all call `onDismiss`, so a dismissal never reports a choice. Only an action calls `onChoose`. An action is `primary` when it is the confirming button and `neutral` otherwise. `busy` disables the dismiss button and every action while a request runs.

The panel animates in over 240 milliseconds and out over 180 milliseconds, and the scrim fades over 220 milliseconds in and 180 milliseconds out. The first opening animates the same way as every other opening. Reduced motion removes these animations.

`Dialog` calls `usePhoneTabsOnClose` with its open state, so the phone bottom bar returns when the dialog closes. When a caller supplies `returnFocus`, the dialog runs it on close in place of the default focus return.

`ConfirmDialog` in `web/src/shared/ConfirmDialog.tsx` is the one-action confirmation over `Dialog`. It shows a title, an optional description, a **Cancel** button, one confirming action and an optional error notice.

`Dialog` keeps no content of its own. A dialog that must keep its last content through the close animation holds that content in its own component.

## Reduced motion

`useReducedMotion` in `web/src/shared/useReducedMotion.ts` reads `(prefers-reduced-motion: reduce)` through one module-local `MediaQueryList` shared by every caller, using `useSyncExternalStore`. Its server snapshot is false. `prefersReducedMotion()` answers the same query outside a component. A component that supplies a duration of zero with reduced motion reads this hook, and `theme.css` additionally removes every CSS animation, transition and smooth scroll under the same preference.

## Scrollbars

`scrollbar.css` defines `.thin-scrollbar`: an 18 px scrollbar, a 5 px inset, a transparent track, and a rounded accent thumb of at least 40 px on each axis. The thumb is drawn through the WebKit pseudo-elements, and the standard `scrollbar-width` and `scrollbar-color` apply only where those pseudo-elements are unavailable. A panel can set `--scrollbar-size` and `--scrollbar-inset` to fit its own padding.

`useScrollbarShift(scroll, active)` in `useScrollbarShift.ts` animates the width of a scroll container's first element child when a classic scrollbar takes or releases space. It starts the 180-millisecond transition only for that shift, applies a real panel resize at once, and throws `A scroll container holds no content element` when the container has no element child. `ProfileButton` uses it on the profile menu while the menu is open.

`useScrollableList(list, deps, scrollElement)` in `web/src/shared/useScrollableList.ts` marks a scroll owner with `data-scrollable` while its content overflows, and observes the content's first child. Its optional `scrollElement` names an external scroll owner for a content list, as the structure drawer search passes its `.dres-results`. Without it, the referenced content element is the scroll owner, as the pickers' `LookupVirtualList` uses its own list. The Discover basis and custom lists, the member list and `LookupVirtualList` use it.

## Assumed-credit caption

`web/src/shared/assumed-note.css` defines `.assumed-note`, the caption style of a value calculated with the configured assumed course credit. It sets the secondary text color, normal weight and wrapping, and the Discover, prerequisites and structure captions use it.

## The module menu

`ModuleMenu` in `web/src/shared/module/ModuleMenu.tsx` renders one module action menu with the same Radix dropdown and `.course-menu` class as the course menu. It receives the module summary, the member courses its caller supplies, the trigger element, the open state and its setter.

The title entry shows the module code, the selected version's credit amount in a `.course-credit` span when the version states one, the word **programme** or **module** in a `.course-menu-kind` span, and the module name. The items follow the Discover actions, the structure actions and **Show courses**.

When `useModuleStructure()` returns a mounted host and the module has a stored catalogue version, the structure actions are the Unplaced studies action and the programme action that `modulePlace` allows. While the host loads, the two add actions show disabled, and a failure shows as an `ErrorNotice`.

While a study plan waits for its placement or a structure waits for a version choice, the menu offers the Discover actions and **Show courses**, and no structure action. The module version prompt returns focus to the menu trigger when it closes.

**Similar courses** and **Similar modules** appear while the site serves the embedding features, and **What this opens** while it serves the prerequisite features. All three call `openDiscoverFromBasis` with the `members` list, and all three are disabled until that list is ready and while it is empty.

**Show courses** opens `ModuleMemberList` in `web/src/shared/module/ModuleMemberList.tsx`, a `PickerOverlay` rendered into `document.body` that shows the member count and one `CourseListRow` per member. **Add all module courses to structure** sits in the overlay header through the picker's `actions` slot, and `cardClassName="expanded-list-picker"` makes the member list fill its card.

On a phone the header's action row puts **Add all module courses to structure** on the left and **Close** on the right, with the module name beneath wrapping in full. The `CourseListRow` rows of the member, basis, custom basis and route lists share the hover highlight of the picker result rows through `list-row.css`. The notice links of the Unplaced studies actions come from `web/src/shared/course/unplacedLinks.ts`, which `CourseMenu` also reads.

`useModuleMembers` in `web/src/shared/module/useModuleMembers.ts` is the one lazy member read of a module row. It returns the member courses, a disabled flag while its one read is unsettled, the failed read's error, and a `begin` that starts the read. `ModuleResultRow` in `web/src/features/search/ModuleResultRow.tsx` and `DiscoverModuleRow` in `web/src/features/discover/DiscoverModuleRow.tsx` use it, and each passes its result to `ModuleMenu` as `members` and `membersDisabled`.

## The brand mark

`BrandMark` in `BrandMark.tsx` renders the product name from the `course-explorer` wording entry. With the `site` prop it adds a slash and the site's served display label. The app top bar passes `site`, and the documentation header renders the bare product mark.

## The course menu

`CourseMenu` in `web/src/shared/course/CourseMenu.tsx` renders one course action menu and its dialogs. It receives the course summary, the trigger element, the open state and its setter, an optional `onInteractionChange`, and a `structureSurface` flag for a card inside the structure of studies.

The menu is one Radix dropdown with `modal={false}` and the `.course-menu` class. The module menu hides while its trigger is clipped or removed, so a closing panel takes its menu with it. The course menu's trigger suppresses the pointer-down default, so a scroll gesture that starts on the card stays a scroll. On a phone the menu is an opaque sheet without blur, rising as it fades in and sinking as it fades out.

`placeCourseMenu` in `web/src/shared/course/placeCourseMenu.ts` runs every frame while a desktop course menu is open, and `COURSE_MENU_GAP` is the 3 px distance it shares with `sideOffset`. The place of the menu has three cases:

- **The menu fits below or above its course.** The popper places it, and `placeCourseMenu` writes nothing.
- **The menu fits on neither side and is at most as tall as the window.** The popper's wrapper takes `data-course-menu="edge"` with `--course-menu-left` and `--course-menu-top`. The menu rests at the window edge that needs the smaller move and holds that edge until it fits again. At the bottom edge the place rounds up the screen to a device pixel, so the whole menu is inside the window.
- **The menu is taller than the window.** The wrapper takes `data-course-menu="tall"` and fills the window as a scroll box without a scrollbar, where only the menu takes the pointer. The menu starts at the top and moves as a whole, and the nearest scrolling area of the course follows by the same distance. The scroll range is the menu height minus the window height. A wheel step beside the menu that the browser cannot use scrolls the wrapper.

In the first two cases the menu hides while its course is scrolled out of view. In the third it stays visible. When the menu closes or the window reaches the phone layout, the attribute and both properties are removed from the wrapper.

The title entry shows the course code, its credits or **Credits unknown**, and its active or inactive state, then the full name. The actions are those of the [course menu](/docs/reference/glossary.md#browser-app), which [Shared course state](/docs/guides/README.md#shared-course-state) states, and **Open in study guide** is an anchor to the official page. **Similar courses**, **Similar modules** and **What this opens** call `openDiscoverFromBasis` in `web/src/features/discover/actions.ts`, which owns that action's recorded store write, tab switch and notice, and they pass it `useUndo().show`.

The Unplaced studies action comes from the course state and the saved holder in `state.structure.courseHolders`:

- An unselected course offers **Add to Unplaced studies**.
- A selected course with no place offers **Remove from Unplaced studies**.
- A placed course offers **Move to Unplaced studies** beside **Remove from {name}**.

While the holder map is `null` after an import, a selected course shows one disabled **Add to Unplaced studies** item and offers no **Remove from** or **Move to** item. An unselected course keeps its **Add to Unplaced studies** action, which adds the course to the selection alone. Each action records one undo step and shows its notice through `useUndo().show`. The comparison notice stays with `useNotice`.

The notices name the course:

- **Added DEMO.X to Unplaced studies**
- **Moved DEMO.X to Unplaced studies**, which also names the holder the course left
- **Removed DEMO.X from Unplaced studies**

The words **Unplaced studies** in them open that list. Outside the structure surface, **Move to Unplaced studies** first asks with **DEMO.X is already in your plan. Move it to Unplaced studies?**, and inside it the move happens at once.

**Mark completed** reports **Marked course DEMO.X as completed**, **Add and complete** reports **Added DEMO.X to Unplaced studies and marked it completed**, and **Remove completion** reports **Removed completion of course DEMO.X**. The add-all actions of the route panel and the module course list state how many courses they added, or **No courses added. Selection unchanged.** A notice that added no course carries no link and no **Undo**.

The component owns three dialogs, and each of them renders through `Dialog`. `ComparisonReplaceDialog` appears when both comparison slots are full. `CompletedCourseDeselectDialog` appears for a completed course that would leave the selection. `ConfirmDialog` asks the move question outside the structure surface.

The **Similar courses**, **Similar modules** and **What this opens** actions of the course and module menus call `useDiscoverFromBasis`, which replaces the custom basis at once unless the user edited that list by hand. A hand-edited list first opens a `ConfirmDialog` titled **Replace your custom basis?**, and its description names all three actions. Cancel leaves the list as it is.

Every dialog returns focus to the menu trigger, and the menu never restores focus after a pointer press on another card. The component also renders the action's `ErrorNotice`. `CourseMenu.test.ts` proves that a card outside Structure names its holder in the removal action, clears the placement, forgets the holder and shows the notice.

`CourseLookupBox` in the same folder is the shared substring picker. It holds the magnifier, the query field and the loading, error, empty and result states in one animated block. Its `frame` prop receives the result panel and renders it inside the caller's frame, and the phone activity control sits at the top of that panel. The custom basis editor passes `frame`, and the Compare and prerequisite root callers omit it and keep the inline results.

The panel keeps the shared `.floating-results` hidden state, fade and lift from `course-lookup.css`, and the custom basis frame overrides its border, border radius, background and shadow inside `.custom-basis-list`. The custom basis panel adds the closed-state visibility delay, the structure drawer search keeps its floating panel and closes at once, and the non-frame course picker keeps its phone activity row below the controls.

`ActivitySwitch` sits inside the control row above 680 px and in its own `.course-lookup-filters` row at 680 px and below. `CourseLookupBox.test.ts` proves both placements and that each control reports its change.

## Where a change belongs

- A help entry belongs in the `sections` of the owning `HelpTip` call site, and a link inside it belongs in `HelpLink`.
- A notice lifetime, a key rule or a placement rule belongs in `NoticeProvider` or `NoticeStack`.
- An undoable notice belongs in `useUndo`. An action whose notice text is its label builds one formatter for both.
- A tab slide value belongs in `tabSlide.ts`, and a phone rise value belongs in `phoneMotion.ts`.
- A panel's scrollbar appearance belongs in `scrollbar.css`, and its shift motion belongs in `useScrollbarShift`.
- A menu action belongs in `CourseMenu.tsx` and in the store action it calls.

| Test file | Covers |
|---|---|
| `web/src/shared/HelpTip.test.ts` | Heading and body links inside the open drawer |
| `web/src/shared/course/CourseMenu.test.ts` | The course menu's removal and undo notices, its Discover actions, and the custom-basis confirmation |
| `web/src/shared/course/CourseLookupBox.test.ts` | The activity control inside the bar on desktop and below it at a phone width, and its reported change |
| `web/src/features/search/ModuleResultRow.test.ts` | A module search row's menu and member courses from its one structure read, the **Show courses**, **Similar courses** and **What this opens** actions with their custom basis, Discover list and notice writes, and a site without the embedding features that keeps **What this opens** and hides **Similar courses** |

`CourseMenu.test.ts` covers:

- a holder-named removal outside the structure surface, with the placement cleared, the holder forgotten and the notice shown with its **Undo** action
- two stacked covered notices with **Undo** only on the newest
- the **Similar courses** and **What this opens** actions that set the custom basis, switch the tab and show the notice
- a hand-edited custom list whose action asks first, whose **Cancel** keeps the list and returns focus to the menu trigger, whose **Replace** replaces it and whose **Undo** restores it
