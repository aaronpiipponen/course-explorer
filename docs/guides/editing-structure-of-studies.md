# Editing a structure of studies

Use the editing controls to add courses and modules, move cards between parts, reorder them and restore a part to its official content.

Every edit belongs to the open profile and changes only your plan. The official content of a programme or module does not change. The example courses named in this page are invented.

Every edit on this tab is one undo step, and [Undoing a change](/docs/guides/README.md#undoing-a-change) lists the actions and the shortcut.

| What you want | What to use |
|---|---|
| Count a course in another part of the plan | [Drag its card](#dragging-courses-and-card-order) there. |
| Keep a course and decide its place later | Drag it to **Unplaced studies**. |
| Add an elective or another module to a part | [The drawer](#placing-courses-from-the-drawer) of that part. |
| Take a course out of the plan | [Remove it](#removing-a-course) in the drawer. |
| Start a part over from its official content | [Reset it](#resetting-a-part). Your choices and places inside it are lost. |
| Change to another degree | [Replace the programme](#replacing-or-deleting-a-programme). |

## Dragging courses and card order

1. Press and hold a course card for a moment, then move it. On a touch screen, hold the card until it lifts, then drag.
2. Move the card over the programme, module or **Unplaced studies** row where it belongs. A dashed outline marks the place it lands, and the cards around it move aside. A collapsed row opens while it is the target.
3. Release the card to move or reorder it. Press Escape to cancel and leave everything as it was.

Dropping asks no question, even when the course is completed or the move crosses programmes. A moved completed course is completed where it lands. Drag within one grid to change the order of its cards.

Drag a card to move it to another part or to change the order of cards. A drag leaves selection and completion as they are. To take a course out of the plan, remove it as [Removing a course](#removing-a-course) describes. To add a course, use the drawer as [Placing courses from the drawer](#placing-courses-from-the-drawer) describes.

The card order belongs to your profile. A reset clears the order of the cards the reset part holds, and the reset of **Unplaced studies** clears the order of the cards in that list. Every other part has its own card order.

### Move a course and take it back

The plan holds **DEMO.PROG** with its `DEMO.NOTE.101` card and its **DEMO.LAB** module, with `DEMO.GRID.101` chosen for **choose 1**. **DEMO.PROG** shows 20 selected credits and **DEMO.LAB** shows 15.

1. Press the `DEMO.NOTE.101` card for a moment and drag it onto the **DEMO.LAB** row. A dashed outline marks where the card lands. Release it.
2. The card is under **DEMO.LAB** and does not show under **DEMO.PROG**. `DEMO.NOTE.101` is selected, and **DEMO.LAB** shows 20 selected credits while **DEMO.PROG** shows 20.

   The course is inside both rows' totals because the module sits inside the programme. Moving the card therefore changes the module total and not the programme total.
3. Drag the card back onto **DEMO.PROG**. It returns to its official place, **DEMO.LAB** returns to 15 selected credits and **DEMO.PROG** shows 20.

![A DEMO.NOTE.101 card lifted from the Fictional Relay Studies Programme and held over the DEMO.LAB module grid between two course cards, with a dashed drop outline and the Add programme and Unplaced studies rows below.](/docs/screenshots/structure-drag.png)

## Placing courses from the drawer

1. Select the name of a programme or module row to open its drawer. Selecting another row changes the drawer to that row.
2. Type a name or code in **Add a course, module or programme**. **All**, **Courses**, **Modules** and **Programmes** narrow the results to one kind.
3. Choose a course or module result. If **Choose module version** opens, pick a version and select **+ add**, or select **Cancel** to return to your search. [Choosing an exact module version](/docs/guides/structure-of-studies.md#choosing-an-exact-module-version) describes the version list.

A course joins that module as a card and is selected.

A module arrives with its own official content, and its required courses are placed and selected. The notice reads **Added** with the module name. When any of your courses moved with it, the notice states how many.

A course or module that is already in that part is refused with **Already in this module**, or **Already in this programme** for a programme.

The drawer leads with the rule of the part and its selected and completed credit totals, then the content under the rule that applies to it. [Reading the tree](/docs/guides/structure-of-studies.md#reading-the-tree) explains the rule, the totals and the credits.

The content sections include the alternatives of a choice rule, such as **choose 1**. [Build a plan from nothing](/docs/guides/structure-of-studies.md#build-a-plan-from-nothing) explains how to choose among them and what the notices mean.

The drawer ends with **Reset this module** or **Reset programme**, described in [Resetting a part](#resetting-a-part). Select a course row in the content to remove that course, and select a module row in the content to remove that module, as [Removing a course](#removing-a-course) describes.

## Removing a course

1. Select the name of the module row that holds the course to open its drawer.
2. Select the course row in the content. An uncompleted course leaves the module and your selection.
3. For a completed course the dialog **Completed course** opens. Select **Move** to place the course under **Unplaced studies** and preserve its completion, or select **Remove** to take it out of your selection together with its completion.

**Cancel**, Escape and a click outside the dialog change nothing. A completed course that already sits under **Unplaced studies** offers **Cancel** and **Remove** alone.

![The Completed course dialog naming DEMO.LAB.201 and offering Move, Remove and Cancel.](/docs/screenshots/structure-completed-course-dialog.png)

> [!WARNING]
> **Remove** in the **Completed course** dialog removes the completion itself. The course is then neither selected nor completed anywhere in the app.

Select **Move** when the course belongs in the plan under **Unplaced studies** with its completion, and select **Remove** when it should leave the plan and every tab. To move a course to another programme or module, drag its card or add it there.

To keep an uncompleted course in the plan without a module, drag its card to **Unplaced studies** or use **Move to Unplaced studies** in its course menu before you select its row in the drawer. Leave a course under **Unplaced studies** when it belongs in your plan but no programme or module should count it, such as an elective or a course from a prerequisite route. [Unplaced studies](/docs/guides/structure-of-studies.md#unplaced-studies) describes the list.

Selecting an uncompleted course row in the **Unplaced studies** drawer takes it out of the selection.

### Removing a module or a programme

Select a module row in the drawer content to remove that module and the courses it contributes. A completed course among them is listed under **Unplaced studies** with its completion, and an uncompleted course among them leaves your selection.

A module whose contents are its official content and that holds no completed course leaves at once.

Otherwise the question offers **Cancel**, **Delete** and, when the module holds completed courses, **Delete all**. **Delete** lists completed courses under **Unplaced studies** with their completions, and **Delete all** drops those completed courses and their completions. A degree programme nested inside another programme or module is taken out the same way, and its question says programme.

Remove a top-level programme from its **⋯** menu with **Delete programme**, described under [Replacing or deleting a programme](#replacing-or-deleting-a-programme).

## One place for a course

A course shows on one card at a time. When a programme or module you add or replace officially holds a course shown in another part, the app asks before it moves the course. One dialog lists every course that moves and the place it sits in.

- **Pull** moves those courses into that part and applies the addition.
- **Keep** applies the addition and leaves each listed course where it is.
- **Cancel** changes nothing.

When the dialog lists no course, it offers **Move** or **Replace** instead.

When the addition moves a module that already sits in your plan, the dialog reads **Move here?**. It names the module and the part or **the programme list** that holds it.

With a list of moving courses, its title reads **Move this module into** or **Move these courses and modules into**, followed by the part's name.

A module that already sits in a part moves with everything inside it: its choices, the courses and modules you added or took out there, and its completions. Its old place disappears.

A module that the programme list holds leaves that list when you place it in a part. A course or module that sits directly under **Unplaced studies** moves into a part without a question of its own.

Selecting a course or module result in a drawer that already has a place in another part opens **Move here?**. It names the course or module and the part that holds it, including **the programme list** when the ordered programme list holds it. Select **Move** to move it there, or **Cancel** to leave the structure as it is. A drag moves without a question, as [Dragging courses and card order](#dragging-courses-and-card-order) describes.

![The Move these courses and modules into Fictional Relay Studies Programme? confirmation, listing Fictional Observation Note Writing with Fictional Relay Laboratory Module as its place and that module with the programme list as its place, above Cancel, Keep and Pull.](/docs/screenshots/structure-pull-dialog.png)

## Resetting a part

Reset a part when you want its official choices and places back and your edits inside it gone.

1. Select the name of a module row to open its drawer and select **Reset this module**, or select **Reset programme** in the drawer of a top-level programme or its **⋯** menu.

   A degree programme nested inside another programme or module reads **Reset programme**, and its reset behaves like a module's.
2. The question offers **Cancel**, **Reset** and, when the part holds completed courses, **Reset all**. Select **Reset** to restore the official content and preserve completed courses. Select **Reset all** to restore it and clear the completions that part holds.
3. When the reset returns a course to the part from another programme or module, a second question lists each returned course with the place it sits in. It offers **Cancel**, **Keep** and **Pull**.

   **Pull** returns those courses to the part. **Keep** leaves each where it is. **Cancel** cancels the whole reset and changes nothing.

   A course under **Unplaced studies** returns to the part without this question. A part that holds no completed course and returns a course shows this second question alone.

**Reset** discards the choices and places inside the part and restores the official ones. It also clears the order of the cards the part holds.

- An uncompleted course that the restored content leaves out leaves your selection.
- A completed course inside the part preserves its completion. It is listed under **Unplaced studies** when the restored content gives it no place.
- A course whose official place is inside the part returns there only with **Pull** in the second question. **Keep** leaves it in the other programme or module.

**Reset all** applies the same restoration and also clears the completions that the part holds before the reset.

A course the part held before the reset comes back selected and uncompleted. A course returned from another place by **Pull** preserves its completion. A completed course that the restored content leaves out leaves your selection together with its completion. A completion held by another programme or **Unplaced studies** is not affected.

A reset reports **Programme reset to its official contents** or **Module reset to its official contents**, for the word its part carries, and shows **Undo** beside the notice.

A reset of **Unplaced studies**:

- clears the places held there and the card order of its cards
- asks no question
- returns a course with an official place to that part
- takes an uncompleted course placed there out of your selection
- preserves a completed course

Its notice reads **Unplaced studies reset**, with **Undo** beside it.

> [!CAUTION]
> A reset discards the choices and places of the part it resets. Replacing or deleting a programme discards them for that programme alone.

## Replacing or deleting a programme

A top-level programme row carries the **⋯** menu with **Replace programme**, **Reset programme** and **Delete programme**, in that order. **Reset programme** is the same action as the reset in [Resetting a part](#resetting-a-part).

**Replace programme** opens the programme picker. Choose the replacement programme as when you add one. A confirmation names the programme that leaves and the replacement.

When the replacement officially holds a course shown in another part, the confirmation lists each course and its place with **Keep** and **Pull** in place of **Replace**, and [One place for a course](#one-place-for-a-course) explains both answers. Otherwise its actions are **Cancel** and **Replace**.

Only the displayed contents of the programme you replace leave the structure. A course you placed manually in another programme does not move. The replacement lists it with **Pull** only when its official content includes it.

A completed course of the programme you replace preserves its completion and takes its place in the replacement content. A completed course that the action would otherwise leave is listed under **Unplaced studies**. An uncompleted course of the programme you replace leaves your selection.

A replacement programme that already sits in your structure moves from there with its contents and is named with that place. Choosing the programme and version that already fill the place closes the picker without a change. A place with no content to compare reports **Programme is unavailable** and leaves the picker open.

**Delete programme** always asks, with **Cancel** and **Delete**. It adds **Delete all** beside **Delete** when the programme holds completed courses.

Only the deleted programme's own displayed contents leave the structure. A course you placed manually in another programme does not move, even when its official home is in the deleted programme.

A completed course the deleted programme holds is listed under **Unplaced studies** with its completion. **Delete all** drops those completed courses and their completions as well. An uncompleted course of the deleted programme leaves your selection.

Deleting the last programme returns the tab to an empty list with **Add programme** and **Unplaced studies**.

**Cancel**, Escape and a click outside a dialog change nothing.

![The ⋯ menu of a top-level programme row, listing Replace programme, Reset programme and Delete programme, the last in red, above the nested module and its course cards.](/docs/screenshots/structure-programme-menu.png)

## Messages about edits and parts

| Message | Meaning |
|---|---|
| **This module is empty.** | The drawer of a module has no content. |
| **This programme is empty.** | The drawer of a programme has no content. |
| **Nothing here yet.** | The **Unplaced studies** list is empty. |
| **Already in this module**, **Already in this programme** | An addition is refused because it is already in that part. |
| **A module cannot be added inside itself** | Placing a module inside itself is refused. |

Every question has **Cancel** and leaves the plan as it is. A reset of a module or a programme asks every time, and so does **Delete programme**. **Replace programme** asks to confirm a replacement that changes the programme.
