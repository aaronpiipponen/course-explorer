# Structure editor

The structure editor shows the official structure of each of its ordered programmes and applies the choices, additions and resets that belong to the open profile.

## Programmes and the official report

The tab holds an ordered list of top-level programmes, each with its own official tree.

A programme is a degree programme or a bare module. The global **Unplaced studies** row sits after the last of them. A small right-aligned **?** row sits at the top of the tree column and opens the structure help drawer, before any notice, version choice or tree content.

The official modules, courses and rules of a programme come from the server as a structure of studies report for the configured academic year, so the same report serves every reader.

A request carries the root identities and the profile's exact module-version selections. A held report answers only its own serving dataset identity and selection identity, and it renders across a reload before any structure request. [Structure pane](/docs/frontend/structure-pane.md#request-handling) states the one batch that reads every missing root and the keys the reports are cached under.

The profile adds its own parts on top: the choices it makes between alternatives, the places it gives to the courses and modules it adds or moves, and the ordered programme list itself. [Course placement and dragging](/docs/frontend/course-placement.md) describes the drag, the card order and the moves.

The report of a programme is read when the programme joins the list. Every missing report is read in one batch when the tab needs it. A held report of the same serving identity and selection identity renders at once. [Structure of studies in the catalogue](/docs/backend/catalogue/study-structure.md) describes the report itself.

The diagram follows the two inputs of the tab through a user action to the saved profile, the card order and the shared selection.

![The official programme reports and the saved profile edits together produce the displayed programmes. A user action adds, replaces, chooses, moves, drags, resets or picks a module version, which saves the profile edits and the card order, updates the shared selection and records one undo step that restores the state before it. A selected course with no place is listed under Unplaced studies, and a completed course left without a place keeps its completion and is shown there.](/docs/diagrams/structure-editing-flow.svg)

## Adding, replacing and deleting a programme

These actions change the ordered programme list. They share one programme picker, one set of answers about the courses that move, and one set of outcomes for the courses of the affected programme.

### The programme row menu

A top-level programme row holds the actions for its place in the ordered list.

Each top-level programme row carries a **⋯** control before its credit counters. On a phone it sits on the title row at the right, level with the expand control at the left. Its menu holds **Replace programme**, **Reset programme** and **Delete programme**, in that order, and the last of them is muted red. A menu opens and closes like every other menu, and it needs no confirmation of its own.

Nested module rows carry no menu. A degree programme nested inside another programme or module is a nested module row, so it carries no menu and every control and action on it matches a module. Its kind label, its reset control, its reset question and its removal question name it a programme, because the official degree type selects those nouns alone.

The kind marker follows the official module type, so a top-level bare module reads **module** while it holds the programme menu and reset of its position.

### Adding a programme

**Add programme** is a full-width row between the last programme and **Unplaced studies**, and it is there in an empty configuration as well.

While the list holds no programme, the same area also offers the **Import** area of [Profiles and language](/docs/guides/profiles-and-language.md#importing-a-file). That area carries a **Choose file** prompt, a drop target, **Copy import script** when the site configures a script, **Export** with the same export list as the profile menu, and the same profile, whole-state and plan confirmations. While the programme list is empty, the tab's **?** adds linked Import, format and script sections. A gray rule separates that import area from **Unplaced studies**.

**Add programme** opens the programme picker and adds the chosen programme at the end of the list. Choosing a search row whose module version policy gives one version places that exact version. A row whose policy gives several opens its version picker first.

A programme that the list already holds is refused with **Programme is already added** and writes nothing.

A programme that another node of the tree displays moves to the end of the list with its whole current contents. The holder move confirmation described under [Shared courses and the addition that wins](#shared-courses-and-the-addition-that-wins) covers it. That section also covers the courses the addition places or moves.

The same picker serves **Replace programme**, where the picked group and its exact version become the replacement.

### The programme picker

The picker narrows programmes and modules by name or by code over the one cached full official catalogue, and a keystroke sends no request.

It lists the matches with the degree programmes before the other modules, then by each row's displayed name and code, then by canonical group identity. The picker holds every match in its list, including the rows that are not on screen. Tab, Shift+Tab, the arrow keys, Home and End move between all of them, and Enter or Space activates the focused row.

One row stands for one canonical module group and shows its official code and name alone. The group matching rule is stated in [Search](/docs/backend/search-and-discovery/search.md#the-full-official-catalogue). The matching candidates of one group are compared by displayed name and code, with the exact version identity as the last tie-break. That order picks the name and code the row displays. Display order selects no version.

A group whose module version policy gives one version adds that version at once, even when the group stores other versions. A group whose policy gives several versions opens the dialog **Choose module version** over the results.

The dialog lists every stored version, the policy's versions first, with its validity bounds, curriculum periods and full exact identity. It offers **+ add** and **Cancel**.

| Answer | What it does |
|---|---|
| **+ add** | Adds that stored version. Any stored version can be added. |
| **Cancel** | Restores the query text with focus in its field. |

A version with no stored rule is refused with its message. The ambiguous hand-off writes nothing. A version reaches the structure only after an explicit pick in the picker.

A module with no version in the current academic year is offered through the policy's fallback version: the earliest later version, otherwise the latest earlier version.

At widths up to 760 pixels a row sets its code on the first line and its name on the second, the name wraps at any character, and the whole row is the activation target. At 680 pixels and below the name clamps to two lines. The dialog's version list scrolls in a bounded window of at most 360 pixels. The ordinary root search list scrolls in its own 300-pixel bound above 760 pixels and fills the pane at narrower widths.

**Add programme** and **Replace programme** open the same picker, pinned to the visible tab area in the same place whatever the scroll position of the tab, and it never moves to the control that opened it. On a phone it fills the tab area from the top edge to the bottom bar.

The backdrop of that picker covers the whole pane, including the tree's padding and the strip above the first row, and its presses reach nothing behind it. The picker narrows while a drawer is open.

Dismissing the picker with Escape, **Close** or a press outside it returns focus to the control that opened it. Focus moves to **Add programme** when that control has left the document. A pick that adds the programme restores focus the same way once the addition finishes.

### Choosing an exact module version

A structure keeps at most one exact version per canonical group.

A root group the server settles as needing a selection shows one inline version picker above the tree. A nested group whose ambiguity the resolved projection keeps shows one too while no study plan waits. The picker carries no text query and preselects nothing. It lists every stored version of that group, the policy's versions first, with a row that shows the code and name above its validity bounds, curriculum periods and exact version identity, and a native **Select** action.

A selection writes only its own map entry and changes no other group. While any group needs a selection, normal reconciliation, pending study-plan placement and tree or programme mutations are suspended, so no saved structure is reconciled away. The picker is reachable even when a required root report is absent.

A nested reference asks for a version only while it is selected and unsuppressed. A placement that names another node excludes its whole subtree. An option the profile does not choose contributes nothing. A reset that clears a branch's choices drops that branch. The drawer can offer unselected optional content as a note without requiring its version.

A root the server settles as needing a selection asks for one whatever the edits remove. While a study plan waits, only the server's settlement of the roots the plan requests asks for a version, and the projection's nested requirements join the gate once the plan is placed.

A pick that would select a second version of a group already holding another raises **Another version of this module is already selected** and writes nothing. A picked stored version with no stored rule is refused with its message and writes nothing. It never replaces a customized subtree in place.

An identity imported from a schema-3 profile or a study plan that the group does not store is a whole-pane error, keeps the stored or pending data unchanged, and offers no automatic substitution or recovery picker.

An operation that removes a group from the displayed tree forgets that group's version entry in the same write. So a programme, module or optional descendant it takes out of the tree is added again with any explicit version while a retained group holds its selection. A selection for a group that the starting tree does not draw keeps its entry. [Structure pane](/docs/frontend/structure-pane.md#the-panes-one-display-projection-and-placed-record) names the pruning helper that removes those entries.

### Replacing a programme

**Replace programme** opens the same programme picker.

A **Replace programme** pick of the programme that already holds the replaced place writes nothing. It closes the picker with the same focus restoration when the version the place renders equals the picked one. A missing hydrated version of that place fails the pick with **Programme is unavailable** and keeps the picker open. A different hydrated version raises **Another version of this module is already selected**.

A **Replace programme** pick of a different programme closes the picker into that replacement's confirmation. Its first control receives focus, and it returns focus to the captured control when it is canceled. A replacement preview that fails or is refused keeps the picker closed, opens no confirmation and restores focus to the captured control, or to **Add programme** when it has left the document. The picker of **Add programme** is open again when a course-pull dialog is canceled or a pick fails.

The confirmation names the programme that leaves and the programme that takes its place. It states that the replaced programme's customization and its uncompleted courses leave the structure while its completed courses are kept. It lists the pulled courses and modules.

| Answer | What it does |
|---|---|
| **Cancel** | Writes nothing. |
| **Replace** | Applies the replacement. |
| **Keep** | Replaces the programme with each listed course left where it is. |
| **Pull** | Replaces the programme and moves the listed courses in. |

The confirmation carries **Cancel** and **Replace**. A replacement that pulls a course carries **Keep** and **Pull** in place of **Replace**, so the answer states whether those courses move in.

A replacement programme that another node already displays reads with the place that holds it, because the replacement moves from there with its whole contents. Only the replaced programme's own rendered contents leave. A course manually placed in another programme keeps that place, and the replacement lists it only when its own official content includes it.

### Resetting a programme

**Reset programme** opens the shared compact reset question, which asks in every state with one short description. [Resetting a part](#resetting-a-part) states the shared question, its actions, their outcomes and the courses a reset touches.

### Deleting a programme

**Delete programme** removes that programme, and it works for the last one as well. Deleting the last one returns the tab to an empty configuration with **Add programme** and **Unplaced studies**.

A deletion through the row menu always asks. Its question names the programme and offers **Cancel** and **Delete**, and it adds **Delete all** when the programme holds a completed course.

| Answer | What it does |
|---|---|
| **Cancel** | Changes nothing. |
| **Delete** | Removes the programme. A completed course it holds is listed under **Unplaced studies** with its completion, and an uncompleted course it holds leaves the selection. |
| **Delete all** | Removes the programme and drops its completed courses from the selection and the completion as well. It takes them out of the tree. Appears only when the programme holds a completed course. |

Only the deleted programme's own rendered contents leave. A course manually placed in another programme keeps that place.

### Dialog responses and focus

**Cancel**, Escape and a click outside a dialog write nothing. **Cancel** sits at the left edge of each of these questions, with the remaining actions together at the right. A dialog restores focus to the control that opened it, and after a replacement or a deletion focus moves to **Add programme**.

### What happens to affected courses

A completed course of the affected programme keeps its completion and its place in the selection. Every other programme and the loose courses under **Unplaced studies** keep their state.

| Course | Outcome when the action leaves it out |
|---|---|
| A course the next content still shows inside the affected part or its replacement | Keeps that place. |
| A course the action would otherwise leave to another part | Is listed under **Unplaced studies**. |
| A completed course the action leaves without a place | Is placed under **Unplaced studies**. |
| An uncompleted course that the affected programme held | Leaves the selection. |

**Reset all** clears the completion of every course the affected part holds. A course the part held before the reset comes back selected and uncompleted. A course returned from another place by **Pull** keeps its completion. A discarded one leaves the selection with its completion. A completion that another holder owns is not affected.

Replacing, resetting or deleting a programme discards the choices and the places inside its scope. A replacement programme that the tree already displays keeps its own subtree, which moves to the replaced position with it.

A course that the affected programme showed does not fall back into a programme the action leaves alone, whether a placement or the official structure held it there. A completed one is placed under **Unplaced studies** instead, and an uncompleted one leaves the display, so the other programme shows it as an official row that is not selected. Resetting the programme that holds the other node returns the course to its official contents there.

## Shared courses and the addition that wins

Every addition follows one precedence rule and one confirmation, and a moved holder takes its contents with it.

### Precedence and first occurrence

A course shows on one card at a time.

The addition that places the course wins. Adding or replacing a programme, or adding a module, that officially holds a course already shown in another node moves the course into the holder that places it. It holds its completion and its place in the selection, and draws the move like any other move. A holder the tree already displays is moved with its whole subtree and takes no course from another holder.

First-occurrence order decides the courses that no such operation placed. The first programme that holds a course draws it, and a second occurrence contributes neither a second card nor credits.

An addition places the unavoidable official content of the added holder and selects it. This includes a module the stored records leave out of the tree and the courses that module holds, while a genuine optional alternative is unselected.

### The move confirmation

An addition asks one question before it moves a course that another node already shows.

Before an addition writes anything, one confirmation lists every course that moves and the containing programme or module that draws it now.

| Answer | What it does |
|---|---|
| **Move** | Applies the addition whole, when the dialog lists no course. |
| **Pull** | Applies the addition and moves the listed courses in. |
| **Keep** | Applies the addition with every listed course left in the containing programme or module that shows it now. |
| **Cancel**, Escape, a click outside | Writes nothing. The **Add programme** picker stays open for another pick. |

An addition that lists courses carries **Keep** and **Pull** beside **Cancel** at the right. There is no prompt when neither the holder nor a course moves.

A course of a holder the tree does not render that sits directly in **Unplaced studies** moves without being listed. A holder the tree renders keeps every course it holds there.

**Replace programme** shows that list inside its own named confirmation when its replacement pulls courses. The confirmation also names the place that displays the replacement programme when a node does, so one prompt covers the replacement. An addition that moves the module itself covers both in that one confirmation.

The title reads **Move here?**. The description names the module and the containing programme or module that holds it, or **the programme list** when the ordered programme list holds the module. The list of moving courses and modules follows when it has any. **Add programme** asks the same way when another node already displays the added programme, and a promoted module offers **Reset** and **Reset all** beside **Move** like every other module move.

A module that the drawer search or a rule row selects is written only after the same confirmation, which asks for nothing when neither the module nor a course moves. A module that sits directly in **Unplaced studies** moves into a programme or a module without a module sentence of its own.

### Adding and moving a module

Adding a module reads its report, and the row shows as busy until it arrives.

An added module that the rule tree does not hold is nested inside the node that received it and carries the **added** mark. A module the rule tree already holds is selected at that official place instead. A course card for a course added through the drawer has a dashed outline. A module cannot be added inside itself. A course that sits directly in **Unplaced studies** always carries the solid outline, because that list is not part of any official structure.

A holder that the tree does not render before the addition takes its own scope's official defaults, so a choice or a place stored inside that scope does not survive into the added holder. The addition resolves the holder identity at its new place, so the holder's own record, a removal record included, does not suppress it. A place outside the added holder and a removal record stay as they are, because the clearing touches only records whose target is inside the holder.

Placing such a course or module in the holder moves it there, and a module brings its current content with it under the same **Move here?** confirmation.

A holder the tree already renders moves with its whole current subtree. Its choices, the courses and modules it adds or removes, the customization inside those and every completion travel to the new place. Nothing of it resets and its old place disappears.

A module that the ordered programme list holds leaves that list as it is placed, so its entry renders at the destination node alone.

The same rule covers a promotion out of a nested position into a top-level slot. Replacing a programme with a programme that it displays keeps the replacement and its whole subtree, while the replaced programme's other content follows the replacement outcome.

### Pulled official content

A holder the tree does not render pulls its official courses and modules out of the nodes that render them. It lists them in the addition confirmation with the holders of the tree the operation starts from.

A pulled module that the ordered programme list renders is listed with **the programme list** as its place. **Pull** takes it out of that list and gives it its own official place inside the holder with everything it holds. A module is listed once, at its highest official level, and moves with everything it holds, so nothing inside it is listed separately. **Keep** leaves each of those items in the containing programme or module that shows it now.

A move and a promotion pull nothing. An official course or module another programme or module renders at the time of the move stays there, and no official course or module of the moved holder is filled in or restored.

## Modules, courses and choices

The tab draws each module and programme as a row, and the drawer shows its official content and its search.

### Rows and labels

Each module of a programme is a row that opens expanded and carries a control to collapse it, and the programme itself is a row of the same kind. A row shows the name, the code and kind, the selected credits and the completed credits.

A module row whose version does not hold the current academic year also shows a small year tag with that version's academic year, styled like the graph module tag. A contributing course with no official minimum counts at the configured assumed value, and the row shows **Assumed credits used** once. A row that grows or leaves the tree clips its content inside its own box, so it does not paint over the rows below while it opens or collapses.

Programme nouns follow the official degree type, so a degree programme nested inside another programme or module reads as a programme there as well. A choice label follows its options:

| Options | Label |
|---|---|
| All degree programmes | **Programmes to choose from:** followed by the option count |
| Other modules | **Modules to choose from:** |
| Direct courses | **Courses to choose from:** |
| Every other entry kind | **Options to choose from:** |

Interaction kind follows position alone, so a row that is not a direct entry of the forest has the controls and the actions of a module.

### The drawer

Opening the row body shows the drawer of that module.

On a desktop viewport the drawer opens at the right of the window below the top bar. It leads with the official rule of the module and the same credit totals, then its search, then its content.

A drawer with no content reads **This module is empty.** A programme row reads **This programme is empty.** A choice where nothing is picked reads **No option selected yet.** A course that was added carries the **added** mark.

Opening or closing the desktop drawer keeps the pane's left edge and narrows it from the right. The cards slide inside their grid while the pane height changes smoothly, and no card is drawn over the next row.

The active row holds still while rows above it reflow, and its pin follows the layout after it changes. The tree correction never adds space above the tree content. Its positive correction is limited by the available scroll above the tree, and near the top the active row may move instead of being held down. The scroll settles once the layout stops without overriding the reader's own scrolling.

The desktop next-tab arrow moves beside the open drawer at the drawer's pace and returns with the tab slide when the tab changes. The drawer's slide follows the operating system's reduced-motion preference and takes its open position at once with reduced motion.

Selecting another row while the drawer is open switches its header and body to that row through the same fade and lift, without moving the drawer frame. That row becomes the anchor, including when the drawer closes.

On the phone shell the drawer is a sheet from 8 px below the measured header to the top of the bottom bar. It is full width with a 16 px top radius, one vertical scroll for all its content, and its results open inside the sheet. The head row shows the module or programme name and its code, with **Close** at the right.

The drawer body takes the shared thin accent scrollbar in its right padding, so its content keeps the same inset whether or not the body scrolls. The drawer's **Close** is the compact text pill at every width, on desktop and on a phone.

The drawer search closes on Escape first. Otherwise an overlaid programme picker takes one Escape alone, and a subsequent Escape closes the drawer and returns focus to the row that opened it.

On the phone shell a press outside the sheet closes it and returns focus to the row that opened it. A press inside the drawer, on its search, or in a dialog, menu or picker it opened leaves the drawer open. At wider widths the drawer is a side panel, and a press on the tree reaches it while the panel is open.

### Course cards

Official content that the rule requires from everyone is shown directly as course cards, with the official code, name, credits and activity state of each course. A course with no official minimum shows **Credits unknown**.

On a desktop viewport every card has the same width and height. A two-line name occupies a fixed title area above the facts and the completion control. A one-line name spreads the spare card height equally between the code, the name, the facts and the completion control. The gaps match, and a long name does not change the card size.

At widths up to 600 pixels a card has a minimum height of 110 pixels. From 601 to 680 pixels it has a minimum height of 116 pixels. A one-line name spreads the spare height equally between the code, the name, the facts and the completion row, so the gaps between them match. The **Complete** control keeps the same bottom padding as it has under a two-line name, and the card padding stays constant. A longer name grows the card.

A tree row name and a drawer row name wrap at any character. On a phone a drawer row places its code and its credit or kind first and its name below them, clamped to two lines and ending with an ellipsis. The code, kind, credit counters and row actions sit inside the row.

A rule that offers a choice between alternatives is shown as a choice. Its drawer names how many options it offers and marks the options that are chosen. A rule that only wraps other rules is shown as the content it wraps, so a wrapper never adds a step. A reference the official data cannot resolve is shown as a note with its reason.

Each course card carries a control that marks the course completed and unmarks it. The completion belongs to the shared course sets, so a course marked here reads as completed in every other tab. The drawer's **Complete** control on a rule row places an unselected course in that rule and completes it, without the **Mark completed?** question that the shared course menu and the graph ask.

### The drawer search

The drawer of a module also adds content. Its search field reads **Add a course, module or programme**. The buttons **All**, **Courses**, **Modules** and **Programmes** narrow the results to one kind.

A course result shows its code, its name and its credits or **Credits unknown**. A module or programme result shows its official code and name. Each result section holds every match and scrolls inside the drawer. The search box narrows courses, modules and programmes by name or by code over the same cached catalogue, and one result is added to that module. A result name clamps to two lines and ends with an ellipsis.

A module that the drawer node's own rule names, an option included, is selected at that official place through the module's choice path instead of being added as a second copy under the node. A module the tree renders elsewhere, and that the drawer node's rule does not name, moves into the drawer node with its whole current structure. A module the tree does not render adopts its official contents there.

The drawer search holds every match in each section, including the rows that are not on screen. Tab moves between all of its rows, Home and End reach the first and last row, and Enter or Space activates the focused result. With **All** selected, Tab leaves the last course row for the first module row, and Shift+Tab leaves the first module row for the last course row.

A course pick resolves the full official summary of that one identity before the addition, and a failure reaches the ordinary error notice. A module or programme result shows its official code and name alone and stands for one canonical group. The group matching rule is stated in [Search](/docs/backend/search-and-discovery/search.md#the-full-official-catalogue).

### Module version dialog in the drawer

A module result in the drawer resolves to one exact stored version.

One policy version is added straight away, even when the group stores other versions. A group whose policy gives several versions opens the dialog **Choose module version**. The dialog names the module and asks to choose the version to add.

It lists every stored version, the policy's versions first, with its official code and name, its validity bounds, its curriculum periods and its full version identity. It offers one **+ add** button per version and **Cancel**. Its list scrolls in a bounded window of at most 360 pixels.

| Answer | What it does |
|---|---|
| **+ add** | Adds that stored version to the structure. Any stored version can be added. |
| **Cancel** | Closes the dialog and restores the results, the query and the category with focus in the search field. |

An outside press or Escape closes the open search. The exact version reaches the structure only after an explicit pick. A version with no stored rule is refused with its message.

## Unplaced studies

[Unplaced studies](/docs/reference/glossary.md#discovery-and-the-structure-of-studies) is the part of the tab that holds the profile's courses with no programme.

A selected course that no displayed structure holds is listed there. Choosing one in that drawer takes it out of the selection. Such a course is loose: it has no holder and no place, so the drawer is the one place that lists it. The drawer keeps its added-course section while the row is open, so a course that leaves the list animates out of it and the empty list collapses instead of vanishing.

The course menu offers the Unplaced studies actions that the course's own state allows.

| Action | Offered for | Notice |
|---|---|---|
| **Add to Unplaced studies** | A course outside the selection | Links **Unplaced studies** to the list |
| **Remove from Unplaced studies** | A selected course with no place | Links the same words |
| **Move to Unplaced studies** | A course that a holder renders, beside **Remove from {name}** | Links **Unplaced studies** and names that holder |

Each action shows its own one-course notice. The completed-course dialog's removal of a course from a holder shows a notice that names the holder without a link.

The two add-all actions, **Add all missing courses to structure** and **Add all module courses to structure**, add their courses at once, whether or not the programme list holds a programme. Each shows one bottom notice with the number of courses the write added, or that every requested course is already selected. Its **Unplaced studies** words open this list. A notice that added no course carries no link.

## Deselecting a course or a module

### Deselecting a course

Deselecting a course takes away its place. A course that is not completed leaves the selection with it.

A completed course is always selected, so a deselection of one opens **Completed course**.

| Answer | What it does |
|---|---|
| **Move** | Places the course under **Unplaced studies** and preserves its completion. |
| **Remove** | Takes the course out of the selection together with its completion, so the course leaves both course sets and every tab reads that at once. |
| **Cancel**, Escape | Leaves the selection as it is. |

A course that already sits under **Unplaced studies**, a selected course shown loose there included, offers **Cancel** and **Remove** alone. Its description states the removal of the selection together with its completion, because keeping a course loose in that list changes nothing.

### Deselecting a module

Deselecting a module takes the courses it holds out of the displayed structure.

A module whose current contents differ from the contents its own place draws for it with its own official defaults, or that holds completed courses, asks first.

| Answer | What it does |
|---|---|
| **Delete** | Removes the module. A completed course among its courses holds its completion and its place in the selection and appears under **Unplaced studies**. An uncompleted course among them leaves the selection. |
| **Delete all** | Drops those completed courses from the selection and the completion with the module. Appears only when the module holds a completed course. |

The question always carries one short description that names the reason it asks. A part whose contents differ from its official content states that removing it discards those changes. A part that holds completed courses states that it holds them. Both sentences appear when both apply. With a completed course it adds the choice between keeping the completed courses under **Unplaced studies** and removing them with their completions.

A module whose contents are the ones its own placement gives it deselects with no question. That includes a course that placement pulled out of another holder. A stored record that leaves those contents unchanged is not a difference, such as an empty choice list, a chosen option that renders the same contents, or a place at an official home.

A changed card order counts as a change when a removal would otherwise ask only about the content of a module. A nested degree programme uses this same path, and only a top-level programme's **⋯** menu always asks.

## Resetting a part

A reset puts a part back to its official content and asks before it changes anything.

### The reset question

The drawer of a module ends with **Reset this module**. The drawer of a top-level programme ends with **Reset programme**, which is the same operation as the row menu's **Reset programme**, the same shared question and the same outcome for the named programme. A nested degree programme reads **Reset programme** and holds the same module interactions, so it opens that shared question with the module operation.

The shared reset question is one compact panel. **Cancel** sits at the left, and **Reset** sits beside it. **Reset all** joins them at the right only when the affected scope holds a completed course.

| Answer | What it does |
|---|---|
| **Cancel** | Changes nothing. |
| **Reset** | Restores the official content and preserves every completed course. |
| **Reset all** | Restores the official content and clears the completions that the scope holds before the write. |

The question's one short description names the part in every state. It reads **This restores this programme's official content.** for a programme and **This restores this module's official content.** for a module. A scope that holds a completed course adds **Keep completed courses, or clear their completions too.**, with the FI resource carrying the Finnish counterpart of each sentence.

**Reset programme** asks from the row menu and from the drawer, and **Reset this module** asks from the drawer, at every press, whatever the scope's contents and completions are. No press reaches a reset without the question.

### Courses returned by a reset

A reset can return courses that another node now shows, and the reset question asks what should happen to them.

A reset whose scope shows courses or modules that another node shows now asks a second question after that answer. **Cancel** sits at the left, and **Keep** and **Pull** at the right. It lists every such course or highest-level module, at any depth, with the containing programme or module that shows it now.

| Answer | What it does |
|---|---|
| **Pull** | Applies the reset and returns those items to the scope. |
| **Keep** | Applies the reset with each of them left in the containing programme or module that shows it now. |
| **Cancel** | Cancels the whole reset and writes nothing. |

A course the scope shows and that sits under **Unplaced studies** returns to the scope without being listed. A course the reset does not show under the scope, because its place there came from a choice or a module the reset clears, stays where the tree shows it.

A scope that holds no completed course and returns a course or module asks through that second question alone. The reset pins the scope's own official courses, so a course with a second official home stays inside the reset scope instead of leaving it.

### What a reset changes

**Reset** restores the official choices and the official places inside that scope and preserves every completed course. **Reset all** applies the same restoration and also clears the completions that the scope holds before the write. The two answers treat a completed course differently:

| Completed course | **Reset** | **Reset all** |
|---|---|---|
| The scope held it, and the official content places it in the scope | Keeps its completion. | Comes back selected and uncompleted. |
| The scope held it, and the reset discards it | Keeps its completion, and is listed under **Unplaced studies** when no place is left for it. | Leaves the selection with its completion. |
| **Pull** returned it from another place | Keeps its completion. | Keeps its completion. |
| Another holder owns it | Keeps its completion. | Keeps its completion. |

A scope that holds a completion and no change at all clears that completion through it. No reset writes to another programme or to a loose course.

The drawer of **Unplaced studies** ends with the reset of that list. It asks no question. It clears the places there and the card order of the cards it holds, returns a course to its official place when a structure holds one for it, and takes an uncompleted course that was placed there out of the selection.

### Card order and the reset notice

A reset clears the card ranks of the courses the named scope holds or restores, and every other holder keeps its relative order. A promoted or moved programme or module keeps the relative order of its courses.

A reset reports **Programme reset to its official contents** or **Module reset to its official contents** for the word its target carries. The reset of **Unplaced studies** reports **Unplaced studies reset**. Each reset is one undo step under that same notice text.

## Undo

Every user action on this tab that reaches the plan of the open profile is one undo step, whatever number of writes it makes. The three automatic writes, the derived course holders, the pending plan placement and the holder-driven selection migration, record no step and are folded into the newest one.

A reset of a programme, module or **Unplaced studies**, a choice, an added or moved course, a deselected course or module, a module version choice, and **Add programme**, **Replace programme**, **Reset programme** or **Delete programme** are each undone once.

The notice of a reset, an added module, or an added, replaced or deleted programme carries **Undo**. The operations that show no notice are undone by Ctrl+Z or Cmd+Z. A kept or pulled course travels with the step, because the step's earlier state is the profile state before its first write. [Notices](/docs/frontend/shared-interface.md#notices) states the shortcut and the undone notice.

## Stored state, waiting and failure

The profile keeps its structure edits and waiting plan, and the tab reports each read, placement and failure.

### Reading and waiting

The ordered programmes, the choices, the places and the card order belong to the profile, so they are there each time the tab is opened. The server answers a structure read from the official data alone.

Reading an official report, adding a module, and loading the content of a placed course each show a waiting state. Only the first load shows a skeleton tree.

### A pending study plan

A profile created from a study plan holds one pending hierarchy. The tab places it on its first read of the official programmes and of every module the plan holds, because a module the official rule does not name needs its own report to render.

While that record is pending the structure content shows its loading state, with the required version pickers reachable above that state, and no editing control is available. The placement waits while the server settles a root group of the plan as needing a version selection. The plan's nested references demand no version before placement, and the resolved projection contributes their requirements once the plan is placed.

The placement is one store write, so a completion or language change another tab made while the reads waited is preserved. A failure of the placement shows its notice, applies nothing and leaves the pending record in place. When the placement finishes, the tab reconciles and the editing controls resume.

### Saved edits beside a waiting plan

A profile restored from a profile file or a saved-data file can hold saved choices, places or placed identities together with a waiting plan, because all three are profile data. The tab then places nothing and performs no structure write. One notice above the structure reads **The plan import paused to preserve saved edits. Your profile is unchanged.**

The profile keeps every saved choice and place, and the waiting plan, as the file supplied them, and no version picker, skeleton or tree is drawn. The Add row and the drawer are unavailable while the notice stands. A read, a language change or another tab's completion causes no placement write, and no version selection reaches the held profile.

An explicit file import installs the validated file through its ordinary owner. Derived read caches are not profile data.

### Placement issues and failures

The issues of a placement, which are the captured items the tab could not place, appear in one notice above the tree. Each names the item and gives its reason, and the notice is visible until it is dismissed.

A failed read or a failed add shows a notice with the failure. While placed content loads, the tree shows the last complete content of the same serving identity and open profile, re-projected in the current language, even after the exact module-version selection changed. A failure of that read shows the notice in place of the tree.

### Changes during a wait

The same waiting state holds while the report of a module another tab placed, or the summary of a course another tab placed, arrives. An add that finishes after the programme list changed is refused without a write, and its picker stays open for another pick.

A confirmation whose module or course moves changed while it waited fails with a notice and writes nothing, so another tab's edit or completion is never overwritten from the render that waited. A module move whose destination cannot be resolved fails with a notice that names the failure. A missing programme report fails with **Programme is unavailable** rather than drawing an incomplete list.

The rule projection and the resolution of the choices and the places are described in [Structure model](/docs/frontend/structure-model.md). The placement edits and the selection migration are described in [Structure edits](/docs/frontend/structure-edits.md). The pane, its dialogs and its reads are described in [Structure pane](/docs/frontend/structure-pane.md), and the placement of a pending study plan in [Study-plan import](/docs/frontend/study-plan-import.md). Each page names the tests that cover its part.
