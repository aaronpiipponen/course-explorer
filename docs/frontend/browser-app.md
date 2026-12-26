# Browser app

The browser app is a tab shell over one current profile, and every tab reads and writes the same browser-held course state.

## The shell and its tabs

The app fills the window as a grid of three rows: the shell header, the tab area, and the bottom of the shell.

On a desktop viewport the header is a top bar. It holds a button for each tab the site serves, the **GitHub** link to the source code repository, **Feedback**, **Docs**, the profile control, and the language control. The address of the **GitHub** link comes from `repositoryUrl` in `config/wiki.json`.

Under the tab area the footer holds the independent-project notice, which names the site's configured university, and the curriculum source line. The curriculum source line names the configured university's curriculum source in the profile language. A bootstrap example site shows the fictional attribution instead.

The desktop top bar is one row at least 60 px tall that wraps from its content. It places the mark first, then the tab buttons, then the actions. When the bar is full, the tab buttons and the actions wrap below the mark.

Below 1600 px the bar uses the compact tab type and spacing and a 120 px profile name. A rule along the bottom of the top bar separates the header from the tab area.

On a phone the header is an empty safe-area strip, and the bottom bar holds a button for each served tab and **More**. **More** opens a sheet above the bar. The sheet holds the profile control, a row with the language control at the left and the **GitHub**, **Feedback**, and **Docs** buttons as one right-aligned group, and the same notice and curriculum source line.

On desktop the three buttons **GitHub**, **Feedback**, and **Docs** are transparent pills with a thin outline. On the phone all three use the same filled accent pill and height.

Each phone bar button carries a short label on one line and the full tab name as its accessible name. The short labels read **Search**, **Compare**, **Prereqs**, **Discover**, **Structure**, and **More**. The **More** sheet has a head row with **More** at the left and **Close** at the right.

Opening the **Profiles · <name>** row in **More** hides the row that carries the language control and the **GitHub**, **Feedback**, and **Docs** buttons, together with the footer. It grows the profile panel upward to its content height above the bottom bar with no empty space below it.

The tabs are **Search**, **Compare**, **Prerequisites**, **Discover**, and **Structure of studies**. A site that serves no embedding features has no **Compare** tab. A site that serves no prerequisites has no **Prerequisites** tab. A site that serves neither also has no **Discover** tab. The app is available in Finnish and English, and the documentation wiki behind **Docs** is in English.

### The profile control

A [profile](/docs/reference/glossary.md#browser-app) is one named set of the app state. A browser with no saved state starts with one profile named My plan and the English language. A fresh browser tab opens on the **Search** tab.

The profile control shows the name of the current profile, and it opens a menu with the profile list. The list shows the selected and completed counts of each profile, written selected first and completed second, such as `4 selected · 2 completed`. It marks the open profile.

The **New profile** control creates an empty profile named after the control, so the Finnish interface names it **Uusi profiili**. A second empty profile takes the next free number, such as **New profile 2**.

A **Save a copy** form holds a **Name** field and a **Save** button that is available once the field holds a name. Below the profile list the menu shows two titled groups, **Import** and **Share and export**. On desktop the whole menu scrolls up to `min(90vh, 760px)`, and the profile list holds its full height.

On a phone the profile control is the first row of the **More** sheet and reads **Profiles · <name>**, with an ellipsis for a long name. Its panel opens inside that sheet. On the phone shell the profile panel takes the first Escape, and a subsequent Escape closes **More** with focus back on **More**. **Close** or a tap outside the sheet also returns focus to **More**.

At 680 px and below the profile panel uses the compact scale: 26 px profile icons and help controls, a 32 px **Save a copy** field, 24 px **Save** and transfer controls, and 32 px export rows. From 681 to 760 px the phone shell keeps its wider content. In that range the profile trigger is at least 44 px tall and the profile select is 48 px.

A profile row name wraps onto up to two lines on a phone. The panel has no scroll of its own because the **More** sheet is the one surface that scrolls. The sheet reserves its scrollbar before the profile panel expands.

Each profile row carries a pencil control labeled with the profile name and a trash control labeled with the profile name. The pencil opens a **Rename profile** dialog whose field carries the name and whose **Save** applies it.

The trash control appears only while two or more profiles are stored. It asks **Delete profile “{name}”?** with **Cancel** and **Delete**, and states when the deleted profile is the open one that the first remaining profile becomes current.

A refused name shows **A profile with that name already exists** or **Profile name cannot be empty** in a red box. The box grows into its place, shrinks away again, and closes after five seconds. With reduced motion the box appears and disappears at once.

### Help drawers

**Search**, **Compare**, **Prerequisites**, **Discover**, and **Structure of studies** each carry a **?** button that opens the screen's help drawer. The profile panel is the only other surface with a **?** button. Each drawer shows linked headings over short paragraphs. Its header stays in place while its body scrolls under it with the shared thin accent scrollbar.

Help links sit inside a heading or a sentence, in the profile language and in the same browser tab. Each drawer links to the pages for its screen:

- The Search drawer follows the showing side. Its courses side links the activity option, **Prerequisites covered** on a site that serves prerequisites, the method heading, and the results entry to the search guide, and the Semantic method to the technical search page. Its modules side links the module search section, the method heading, and the results entry to the search guide. It keeps the Semantic link and omits the activity option.
- The Prerequisites drawer links its basis, its inferred option, and its route and graph entries to the prerequisite guide, and its inferred evidence to the inference development logs.
- The Discover drawer links its options, mode, basis, category coverage, similarity, and marks entries to the guide and technical pages. The inferred mark's sentence links to the inference development logs.
- The Compare drawer links the **Compare**, **Percentages**, and **Analysis** headings and **overall relatedness**, **overlap**, **overlap labels**, and **not available** to the comparison pages.
- The Structure of studies drawer links its headings and its **Add a degree programme**, **Unplaced studies**, **drag**, **restore official content**, and **profile** links to the structure and profile guides. While the programme list is empty it adds the Import, format, and script sections.
- The profile drawer links the Profiles, Import, Export, **Copy link**, **Show code**, and **Scan code** headings to the profile guide. Its **Import documentation** links name each configured format's guide and the JSON profile export and all-saved-data guide.

On a phone a **?** drawer nested in an options sheet takes the first Escape, and a second Escape closes the sheet and returns focus to its trigger.

## The site's features

The app reads the site's three feature switches and its display label before it mounts the shell. The bootstrap asks the server for them once with the shell's own request. It shows **Loading site features** while the answer is pending, and on a docs page it keeps the served page on screen in place of that line. It shows the ordinary failure notice if the request fails.

The answer also carries:

- the serving dataset identity and the configured instance key
- the display label and the university's English and Finnish display names
- the English and Finnish curriculum source attribution statements
- the configured [assumed course credits](/docs/reference/glossary.md#courses-and-the-catalogue)
- the configured study-plan import script and formats

The app builds the page title from the product name and the display label as `course-explorer/<display label>`, and the site mark renders the same label. The footer notice uses the university name of the profile language, and the footer source line uses the attribution statement of the profile language.

The assumed course credits count a course with no official minimum credit at the assumed value in the credit totals and in the browser's route and graph calculations.

The app mounts one bounded read cache and one bounded persistent discovery cache for that dataset identity above the tab panes. The read cache holds the eight most recent successful reads. The answer lives for the visit and is not polled or retried. A profile switch or an ordinary navigation does not ask for it again.

Each switch serves its own features:

| Switch | What the site serves when it is on |
|---|---|
| Embedding features | Comparison and recommendations |
| Inference features | Inferred prerequisites and the controls and marks that describe them |
| Prerequisites features | The prerequisite graph, Next courses and the prerequisite coverage read |

Discover is served while the embedding or the prerequisites switch is on. Without the answer the app does not mount, because a switch it cannot read would leave a control serving a feature the server refuses.

### When a feature is off

A tab the site does not serve is absent from the shell's tab controls, the tab ring, and its arrow keys. A stored open tab of a hidden **Compare**, **Prerequisites**, or **Discover** renders **Search** instead. The stored value in the browser tab's session storage is left as it is until a deliberate navigation replaces it.

The controls of a hidden feature are absent in the same way:

- the comparison entry of a course menu
- the **Similar courses** and **Similar modules** entries of a course and module menu
- the **Open prerequisite graph** entry of a course menu
- the **What this opens** entry of a course and module menu
- the comparison slot mark on a card
- the semantic help item of **Search**
- the **Prerequisites covered** filter of **Search**
- the **Recommended courses** and **Recommended modules** lists of **Discover**
- the **Next courses** list of **Discover**
- the **Inferred** toggle and its help item of **Prerequisites**

A site with prerequisites off and embeddings on offers the two Recommended lists in **Discover** and sends no next-course request.

### When a report is cached

Every cached read reports the serving dataset identity. A response carrying another identity clears the values the cache held for the previous one.

The read cache holds successful reads. A successful discovery report of any of the three lists also persists, so a reload shows the report the browser holds for the same next-course, course recommendation, or module recommendation request without a server read.

A successful structure report renders across a reload before any structure request, and only for the serving dataset and the selections that produced it. [Browser state](/docs/frontend/browser-state.md#async-reads-cancellation-and-request-identity) states the discovery cache's entries and the bound on its stored envelope.

The serving dataset identity changes when the serving process restarts. A change of the Selected pointer and an in-place change to served data therefore both reach a browser after the restart that [Operations](/docs/operations/README.md#derived-files-served-data-and-the-web-restart) states.

They then show on an uncached read or a reload. A tab with no uncached read keeps the values it already holds until then. Nothing polls the identity or asks the server whether the data is fresh.

Hiding a control does not change any saved value. The two comparison slots, the saved **Discover** list, the saved **Inferred** toggle, the saved **Prerequisites covered** filter, and the course sets are the profile's own values. The profile holds them whether or not the site serves their controls.

The open tab is not one of them: it belongs to the browser tab's own session storage, so a reload of that tab restores it and another tab keeps its own. No feature switch is part of the profile schema or of the saved envelope.

## The feedback page

**Feedback** opens `/feedback` as its own page rather than a course tab, and a direct reload of the page reads the form again. Every feedback view enters with one fade and a short rise on mount, the loading view included.

The app, documentation, feedback, and scanner pages share one history entry each, so **Return to app** and the browser's back action restore the app entrance and the tab that was open. [Feedback page](/docs/frontend/feedback-page.md) states the form, its image limits, the derived publication default, the acknowledgment states, and the failures.

## Docs and its addresses

**Docs** opens the documentation at its own path with a full document load: `/docs` for the wiki home and `/docs/<id>` for a page, with the page's heading in the fragment. The full load keeps an old app tab from asking for a documentation chunk of an earlier build.

A click on a wiki link inside the documentation writes one history entry and shows the page without a full document load. The address it writes is the one a reload opens.

A reader that runs no JavaScript sees the page's text and a page navigation list at that address before the app mounts. The app keeps that text visible while the documentation chunk loads, and leaves it in place if the chunk cannot load. [Documentation wiki](/docs/frontend/documentation-wiki.md) states the pages and the served documents.

## The scanner page

**Scan code** in the profile menu leaves the app for `/scan`, a page of its own that reads a flashing plan transfer through the camera. The page enters with the same fade as the documentation page. The page keeps one history entry, and **Return to app** and the browser's back action restore the app entrance and the tab that was open. A direct reload of `/scan` starts the camera again and holds no piece.

**Show code** shows the open profile as a repeating loop of codes with a caption such as **Pieces: 5, repeating** and a note that anyone who can see the code can read the plan. Every code of one transfer has the same size.

The scanner reads the pieces in any order and shows the pieces held so far in a status row under the camera view as a progress meter such as **3 of 5**. The camera frames stay in the browser, and no frame, piece, or plan reaches the site.

The scanner page opens the camera and reads codes from it. It asks for the environment camera and attaches the stream to the page's video element. It draws each ready frame into an off-screen canvas of at most 800 pixels on its longer side and hands the pixels to the reader.

The camera runs while the page holds no complete payload, stops while the confirmation or the failure dialog is open, and stops every track when the page leaves or the payload is cleared. A stream that resolves after the page leaves is stopped at once.

The camera messages are:

| Condition | Message |
|---|---|
| A missing camera device, or a camera that cannot be opened | **The camera is not available here** |
| A refused camera permission | **Camera access was not allowed** |
| Any other failure | Its own error |

The page holds one collection of pieces, shows the pieces held so far in its status row, and opens the shared profile confirmation with the payload the collection rebuilds. A canceled confirmation empties the collection, so the camera runs again from the first piece.

A series whose courses and modules this site's catalogue does not hold opens the failure dialog **The plan link could not be opened** with its reason and one **Close** button, and nothing is written. The page sets the document title to its localized heading and restores the previous title when it leaves.

## Navigation and scrolling

A tab opens from its button in the desktop top bar or the phone bottom bar, from the arrow at either side of the tab area on desktop, or with the left and right arrow keys. The tabs the site serves form a ring, so the last tab leads back to the first. A move travels the shorter way round the ring.

An arrow key is ignored while the focus is in a text field, a text area, a select control, or an editable element, and while a menu or a dialog is open.

At a phone width the arrows are absent, the shell has no top bar and no footer, and the served tabs sit in one bottom bar together with **More**:

| Site features | Bottom bar items |
|---|---|
| Every feature | Five tab items plus **More** |
| Without the embedding features | Four plus **More** |
| Without the prerequisites features | Four plus **More** |
| Both off | Two plus **More** |

Each item is at least 44 px wide and 56 px tall. The active tab alone carries the current mark, a line across the top of its button. **More** opens the sheet of shared controls and closes on **Close**, on Escape, or on a tap outside it. It also closes when the shell leaves the phone width and returns closed when the width returns. Neither resize dismissal moves focus to a hidden trigger.

While a course drag is active the bottom bar keeps its current visibility, whatever the pane's autoscroll does. Otherwise, while the open tab content scrolls down, the bottom bar hides and the tab area expands into its space.

The bar stays near the top, with no hide within the top 24 px. It hides only when at least its own measured height plus 24 px remains below the scroll position. It stays hidden through an upward bounce within 48 px of the bottom. It returns on an upward scroll beyond that, at the top, or after a dismissal or choice.

A dismissal or choice returns the bar when it closes a course menu, sheet, picker, drawer, help panel, or confirmation dialog, submits a search, or switches the Discover list. Scrolling inside a sheet, drawer, picker, or menu leaves the bar alone, so that surface does not resize under the finger. This applies to the phone shell alone.

A horizontal swipe in the open tab selects the next tab when it moves left and the previous tab when it moves right, and the ring wraps in both directions. A swipe counts only after it travels 8 px with horizontal dominance. It selects one tab when it travels at least 48 px, and it works only with touch input. A vertical gesture scrolls the pane.

A gesture that starts on a course card, a structure course tile, or a Discover result row follows its direction, so a horizontal one selects a tab and a vertical one scrolls. A structure course card keeps that behavior until its hold activates a drag. A quick tap opens its menu, travel before the hold scrolls or swipes as before, and an activated drag holds the open tab and the tab ring until it ends.

While the body carries `course-dragging`, the swipe handlers release any pending swipe, the arrow keys select nothing, and the phone bar records a scroll position without hiding or revealing itself. The drag therefore owns the input and the bar keeps the place it had. Escape cancels the drag.

A gesture that starts on any other button, a link, a field, the prerequisite graph, the route panel stack, a drawer, a picker, a profile menu, or an open dialog leaves the open tab unchanged. A gesture while a drawer, a picker, a menu, or a dialog is open does the same.

Only the open tab scrolls. The shell is one window-high grid, so the desktop top bar and the footer hold their places and the pane alone carries the scrollbar.

On a desktop viewport a wheel step on a side arrow scrolls the open pane, and the arrow's glow takes no pointer input. On a phone the shell has no top bar and no footer.

The pane begins at the top of the window below the safe-area strip, and the bottom bar holds its place under it until a downward scroll hides it. The viewport declaration asks for the on-screen keyboard to overlay the content, so a focused field does not resize the shell or move the bottom bar.

The pane that leaves during a transition takes no input and is hidden from assistive technology while it moves. A pane's content rides with it as one piece. A row that would otherwise animate its arrival, its position, or a meter holds that motion until the pane stops, so nothing inside the pane travels at its own speed.

The shell header reports its own height to the document root, and the help drawer and the structure drawer begin below that measured edge. On a phone they therefore clear the display cutout. The open profile panel paints above the arrows at either side of the tab area on desktop, so its help and export controls accept ordinary pointer input at every width, including 360 px.

The left and right arrow keys wrap between the tabs, and at a desktop width the arrow buttons at either side of the tab area are shown.

The document matches the shell's height at every width, so the window carries no page scroll beside the shell. Opening the app, including the return from the documentation, feedback, or scanner page, places the window at the top. The documentation page scrolls the document itself, and the feedback and scanner pages scroll in their own full-height pane.

Everything that moves follows the operating system's reduced-motion preference. With reduced motion the following draw their end state at once: a tab change, a drawer or panel, a phone sheet or menu, the More utility row, the phone bottom bar, a profile notice, a changing notice, an option switch, a result arrival or re-sort, a meter, a graph layout, a route lighting, a skeleton, and a wiki sidebar, page, or anchor scroll.

The static styles of each state show what it means: the selected switch option, the lit route edges, a loading label, and the content of an open panel.

## Profiles and shared course state

Everything a profile holds switches together: the language, the selection, the completion, and the settings of each tab. Switching the profile rebuilds the tab area, so every tab starts from the state of the profile that is current.

The open tab is not part of a profile. It belongs to the browser tab and lives in that tab's session storage, so a reload keeps it, another open browser tab keeps its own, and a fresh browser tab starts on **Search**. Switching, importing, or restoring a profile leaves the open tab where it is. Opening a course's prerequisite graph from a card moves only the browser tab that asked for it.

The selection and the completion are shared by every tab. Selecting a course in one tab selects it in every other, and the same course menu opens on every course card. Selecting the open row again closes its menu. On a phone, a tap on a course card centers the card between the visible header and the action menu, adding temporary space below the list when the list cannot otherwise scroll that far.

The menu's title entry shows the course code in purple and the credits with the active or inactive status on its first row. The status sits at the right in the ordinary card style, and only the code is purple.

The full course name sits below, then a gray separator line, and the name wraps to as many lines as it needs. [Shared course state](/docs/guides/README.md#shared-course-state) states the actions below the separator and the Unplaced studies action that the course's own state allows.

**Mark completed** completes a selected course in place, and **Remove completion** clears the mark and leaves the course selected. [Shared course state](/docs/guides/README.md#shared-course-state) states the bottom notices those actions show and the question that a course outside the selection raises.

The graph's **Complete** button adds an unselected course to Unplaced studies with the added notice. It changes the tint of a course already in the structure without a notice, and shows no notice when it removes a completion. In the structure drawer, the **Complete** control on a rule row's course places an unselected course in that rule and completes it, without that question.

Each course action shows its result through the notice provider, and [shared course state](/docs/guides/README.md#shared-course-state) states the words and the link of each notice.

### The notice area

The bottom notice area stacks every visible notice newest first in one centered column. There is a gap between notices and no count or height cap, so a newer notice neither replaces nor covers an older one. Each stack belongs to the tab that showed it and moves with that tab's slide.

Each timed notice closes after 2.2 seconds from its own arrival, and each distinct timed notice keeps its own timer. A notice that carries a persistent key stays until that key is dismissed. Showing the same key again replaces that notice's words in place.

Only the newest covered action's notice carries a working **Undo**. Older covered notices keep their words and timers without it. On a phone that **Undo** is the only way to undo a covered action.

A notice can link one phrase inside its words, and the link runs through the same action boundary as a notice button. The open browser tab's undo history holds 10 changes, and a notice that follows an undo reads **Undone:** and the action.

On desktop the stack sits above the app footer's top border. On the phone it rises above an open course, programme, or profile menu, a bottom sheet, the minimum-route control, or its route result. It returns when that overlay or control goes, and it sits above their scrims too.

A result tall enough to reach the notice pushes it off the top of the window rather than covering the result. A stack keeps its place while it leaves with its tab.

Over a dialog, a confirmation, a picker, or an open help drawer the stack keeps its bottom position. It sits above the scrim and below the panel of a dialog that does not fill the screen. It sits above a full-screen surface, every picker, and the help drawer. [Shared interface components](/docs/frontend/shared-interface.md#notices) describes the provider, the stack, and the placement rules.

**Open in study guide** opens the official page of the course in another browser tab. A course that holds a comparison slot carries its slot letter on its card. A site that serves no embedding features omits that letter from the card and from its accessible name.

A canceled touch scroll leaves Enter and Space available on the card that holds focus, and the scroll itself opens no menu.

## Language and labeled analysis

The app language belongs to the profile. The language control switches between FI and EN, the pressed side is the language in use, and the control reports that language in its accessible name.

The change reaches every app-authored word and the official course names, which are shown in the chosen language when the catalogue holds one for it. Where the catalogue holds no name in the chosen language, a course or module shows the name in the other language and then its code. Changing the language leaves the study state alone.

Data is labeled apart from the official data:

- Inferred prerequisites take part in the prerequisite graph only while **Inferred** is on, and only on a site that serves inference features.
- The Discover next-course request carries `include_inferred` as the site's inference switch. Inferred prerequisites therefore take part in that read whenever the site serves inference features, with no toggle.
- The Recommended courses request carries no inferred flag, because that read computes no prerequisite eligibility.
- A comparison states that it is course information analysis rather than official equivalence, and it notes when derived text took part. A recommended course notes derived text in the same way.

The prerequisite graph states the origin of every relationship it carries: official, inferred, or composed. A course card carries the **inferred** mark only when no official relationship reaches that course, so a course that the official data also names reads as official. A next course that the basis reaches only through inferred prerequisites carries the **inferred** mark. [Prerequisite graph view](/docs/frontend/prerequisite-graph-view.md) states the marks the drawing carries and how it draws an origin.

## Saved state and transient reports

The [browser state](/docs/reference/glossary.md#browser-app) is the saved state of every profile in the browser's local storage. A profile saves its language, its selection and completion, and the settings of each tab. Those settings are:

- search text with its activity scope, filter list, and showing side
- the two comparison slots and the comparison picker fields
- the prerequisite root with its search field, toggles, route basis, exclusions, and node marks
- the discovery list with its mode, basis, custom list, selected filter, module type, and scope
- the ordered programmes with their choices, places, card order, and pending study plan

The open tab lives in the browser tab's session storage instead.

What a profile saves and what a report holds are separate. Two server reports reach browser storage. A successful discovery report of any of the three lists joins the discovery cache, and a structure report joins the derived structure store. Each stored report answers only its own serving dataset identity. A stored structure report also answers only its own root and module-version selection.

Every other tab report lives only while its pane is on screen, with the successful values the read cache holds for their request keys. The read cache is never part of a profile, and the derived structure store holds no user state, mark, completion, or selection.

The submitted search is held apart from its pane. The submitted text and its report sit in a session that spans the tabs and lasts while the profile is open, so a move to another tab finds them there.

A change from a user action is written to storage before it is published. A write that fails therefore publishes nothing and shows a notice that names the failure.

The stored envelope is read back at startup and validated before the app starts. A schema version other than 3, a missing current profile, or a malformed profile or tab setting fails the start with a notice in English, while the saved value is left as it is.

Each feature constructs requests from its relevant profile inputs and submitted values. The profiles belong to the browser that holds them.

Every tab of one browser shares the current profile. A save re-reads the saved state, applies its change to that value, and writes the result. An open tab follows the browser's storage event. A course marked in one tab therefore appears in the other open tabs, and a profile switch reaches them as well. Another tab's change is never overwritten by a stale copy of the state.

### Files and the failure screen

The profile control offers an **Import** group that holds the file area. The area takes one own profile or whole-state file or one configured study-plan file through **Choose file** or by a drop, **Scan code**, and **Copy import script** when the site configures a script. A **Share and export** group below it holds **Copy link**, **Show code**, **Export**, and the **?** help control.

The **Structure of studies** tab offers the same import area below **Add programme** while its programme list is empty. That area shows the **Import** heading, the **Choose file** prompt and drop control, **Copy import script** when the site configures a script, and **Export** with the same export list as the profile menu. The tab's **?** adds the import, format, and script sections while the list is empty.

The export list is open for several consecutive downloads. It sits below that row, and it opens with **Select which file to export** above its rows. Each row names one profile or **All saved data**. An exported profile does not become the current one. A profile downloads as `course-explorer-profile-<profile name>.json`, with each character that a file name cannot hold replaced by `_`. The whole saved data downloads as `course-explorer-saved-data.json`.

The own profile and whole-state files always reach the import area. The site's configured study-plan formats are the only other files it accepts: a configured saved page by `.html` or `.htm` or media type, a configured plan PDF by `application/pdf` or `.pdf`, and a configured capture by its `type`. The drop note names the JSON profile export and the configured formats:

- **or drop a JSON profile export, Sisu saved page, Sisu plan PDF or Sisu capture** on a Sisu site
- **or drop a JSON profile export, Peppi saved page or Peppi capture** on a Peppi site
- **or drop a JSON profile export** where the site configures no format

A file that no configured format recognizes is refused with **This file is not one of this site's import formats. Use a file type listed in the import area.** and changes nothing.

Each import kind has its own confirmation or dialog:

- A profile file asks for a confirmation that names the profile it holds. A new name gets **Import**, which creates a new current profile through the store. A name that another profile holds gets **Overwrite** instead. The confirmation states that it replaces that profile's saved data and makes it current, and the notice **A profile with that name already exists** enters above the buttons.
- **Copy link** copies the open profile as an address. The panel reports **Link copied. It holds your whole plan, and anyone who has the link can read it.** for five seconds.
  - Opening that address asks the same confirmation as a profile file.
  - The link holds the same profile as its export file, apart from the holder map of the Structure of studies that the receiving browser rebuilds.
  - The plan sits in the part of the address after `#`. The app removes the fragment when it reads it, and no request carries it.
  - A link whose ids the receiving catalogue does not hold, a link of another format version, and a damaged link each open a failure dialog with their reason and one **Close** button, and write nothing.
- A file of the whole saved state asks for a confirmation that states that it replaces every profile in this browser. The page reloads after the replacement, so every open tab follows the replaced state.
- A saved page, plan PDF, or capture runs through its configured reader and the one resolve step. It then asks in the generic **Import study plan** dialog with a **Profile name** field whose placeholder is the next free **New profile** name.
  - The dialog names the programmes in order, a module that waits for a version choice, and every omitted item with its label above its reason and any official candidates.
  - Confirming creates the profile with its resolved plan pending on the tab's first Structure of studies read.
  - A name that another profile holds applies the same **Overwrite** rule and the same notice.
  - The resolve reads agree on one dataset identity in each read batch, and cancel writes nothing.

A canceled, dismissed, or failed confirmation writes nothing. A file of another kind, or a file whose content does not hold the current shape, is refused with a notice and changes nothing. After an import, a selected course in the plan shows a disabled **Add to Unplaced studies** action until the app knows which programme holds it.

The **?** control in **Share and export** opens a drawer with linked headings for Profiles, Import, Export, **Copy link**, **Show code**, and **Scan code**. The Import section describes the saved-page import and lists **Import documentation** links to each configured format's guide and the JSON profile export and all-saved-data guide. In the empty **Structure of studies** import area, the tab's **?** adds the import, format, and script sections without the profile, export, link, and code sections.

**Copy import script** appears only when the site configures a script. It copies that script to the clipboard: the Sisu script of [Importing a Sisu plan](/docs/guides/sisu-import.md#the-script) or the Peppi script of [Importing a Peppi plan](/docs/guides/peppi-import.md#the-script). It then reports **Import script copied** in a green notice that closes after five seconds, or **Could not copy import script** when the copy fails. The copy leaves the profile menu open.

When the saved state cannot be read, the failure notice appears in place of the interface with **Export saved data** and **Reset saved data**, and that screen reads in English alone. The notice names what could not be read: an unreadable saved value, an unsupported version of the stored state, a state that names no open profile, an invalid profile, or the saved state of one tab that is not valid.

The export downloads the stored text as it is, so a broken state can be repaired by hand. The reset asks for a confirmation titled **Reset saved data** that names the deletion of every profile, and it then starts again with one profile named My plan.

The diagram follows the feature read, the browser state, and the caches that the other reads use. Before the shell mounts, the app asks the server for the site's feature switches and the serving dataset identity once and holds the answer for the visit.

A tab action is written into the browser tab's session storage before the open tab changes. A course or settings action is written into the saved profiles before the current profile is published. A course or settings action that changes the plan records a step in the open browser tab's undo history.

An undo writes its restored covered state into the saved profiles, and the current profile also encodes the open profile as a plan link and a plan code for another device.

The current profile supplies the request inputs. A typed client sends them to the read-only web server as a read request, and the server report becomes the result that the open tab shows. A successful report joins the read cache, a discovery report also joins the discovery cache, and a structure report joins the derived structure store.

![Before the shell mounts, the app asks for the site's feature switches and the serving dataset identity, and a tab action is written into the session storage that holds the open tab. A course or settings action is written into the saved profiles, a plan-changing action records a step in the open browser tab's undo history, an undo restores the saved profiles, and the current profile supplies the request inputs and encodes the plan link and plan code. The server report becomes the result the tab shows, a successful report joins the read cache, a discovery report joins the discovery cache, a structure report joins the derived structure store, dashed boxes and lines mark cached, transient or derived values, and the accent arrow marks the read request.](/docs/diagrams/browser-state-flow.svg)

## Requests when a tab or a profile changes

A read belongs either to a tab pane or to the search session, and the two have different lifetimes.

A pane-owned read is canceled when its inputs change or when the pane leaves the view, and a result that arrives after its request was canceled is dropped. A pane therefore shows only a report that belongs to the inputs in force. A response that is not successful becomes a failure the pane shows. [Browser state](/docs/frontend/browser-state.md) states the read rule, the cache, and the request identity behind each pane.

The prerequisite graph read is served from the read cache. One cache lives above the panes for as long as the feature bootstrap holds, so a graph that was read once is shown again when the pane reopens, when another tab is opened, and when the profile changes, as long as its structural inputs match.

Leaving the pane aborts a read that is running and keeps every successful value. A cached value is shown without a request, and only a structural input the cache does not hold asks the server.

A successful prerequisite route calculation joins the same cache under the graph's structural key and the live route inputs. The minimum route runs in a browser worker over the solver structure of the held report. [Graph layout](/docs/frontend/graph-layout.md#the-hooks-and-the-graph-key) states the key it is held under and the modules that calculate it.

The route appears only on an explicit **Find minimum route** click. Clearing it, changing an input, leaving the pane, or remounting the pane clears the visible route, and returning to earlier inputs does not restore it. A further explicit click with the same inputs shows the held value without starting a worker.

The held drawing, its route control, and its route stay on screen while the pane slides out and go with it, and the pane's reads stop once it has left.

The search session lives above the panes for as long as the app is open. It holds the submitted text and its report rather than the text in the field. Only a submitted request is read, and a successful report joins the shared read cache, so resubmitting the same request shows it without a new search request.

A move to another tab leaves the session in place. A change to the app language or to the activity scope re-runs the submitted query even while another tab is shown. The session ends with the profile, so switching the profile drops the submitted search and its report.

The Search filters except **Prerequisites covered** narrow the held report in the browser, with no request and no change of result order.

The **Credits** slider's ends are the smallest and largest credits among the showing side's held results. They cover results with every other active filter applied and the **Credits** filter excluded. Before a search has run, or while the filtered results state no credit value, they are the catalogue filter options' credit bounds for that side. A stored credit value outside the ends clamps onto them and writes the clamped pair into the profile's filters.

The Search tab reads the filter options when it opens, and the panel reads that cached report. The module **Academic year** list and its **Any** default therefore come from the catalogue's filter options. **Prerequisites covered** asks its one coverage read while the option is not **Any**, and that answer joins the same read cache.

Switching the profile rebuilds the tab area, so a pane-owned read of the previous profile is abandoned as well. An operation that finishes after a profile switch is checked against the profile that started it and writes nothing.

A failed read shows one notice in the profile language with a short summary, and the diagnostic text is shown as it arrived. A narrowing box reads the one cached full official catalogue and filters it locally, so it sends no request per keystroke and needs no debounce.

The Compare picker, the prerequisite course box, the programme picker, and the drawer search hold every match in their list. Tab therefore enters the list at its first match and leaves it after its last one.

The keyboard moves between all of its rows with Tab, Shift+Tab, the arrow keys, Home, and End, including the rows that are not on screen. Enter or Space performs the focused row's action. A long list draws only a window of its rows, which [Browser state](/docs/frontend/browser-state.md#async-reads-cancellation-and-request-identity) describes.

The shared course lookup that Compare and Prerequisites open suppresses a pick after a canceled touch scroll, so a scroll leaves Enter and Space available for the focused row and picks no course. The module and programme pickers and the drawer search carry no touch capture. The Search result list has its own window.

## The tab layouts

The Search, Compare, and Discover tabs arrange their controls and their reports at the desktop, intermediate, and phone widths. [Tab layouts](/docs/frontend/tab-layouts.md) states the Search, Compare, and Discover layouts, including their phone controls, their result rows, and their pickers.

The behavior of each read behind those tabs is described in [Search](/docs/backend/search-and-discovery/search.md), [Comparison](/docs/backend/search-and-discovery/comparison.md), [Next courses](/docs/backend/search-and-discovery/next-courses.md), and [Recommendations](/docs/backend/search-and-discovery/recommendations.md). The stored state and the request lifecycle are described in [Browser state](/docs/frontend/browser-state.md). The structure tab is described in [Structure editor](/docs/frontend/structure-editor.md), the prerequisite tab in [Prerequisite graph view](/docs/frontend/prerequisite-graph-view.md), and the wiki in [Documentation wiki](/docs/frontend/documentation-wiki.md).
