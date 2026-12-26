# Planning a structure of studies

Use the Structure of studies tab to add programmes, choose module versions and see which courses and credits the plan needs.

The tab holds an ordered list of programmes for the open profile. A programme is a degree programme or a top-level module. Each one shows its official modules, courses and rules, and your choices, places and additions join them.

The example courses named in this page are invented.

## Adding a programme

1. Open **Structure of studies** and select **Add programme**.
2. Type a code or name in **Filter programmes and modules by name or code**, then choose the row of a programme or module.
3. If **Choose module version** opens, pick a version and select **+ add**. When the module offers one version, it joins the list at once.

The programme appears at the end of the list, before **Unplaced studies**. Its official required courses appear as cards and are selected, and the structure shows the module rows it contains.

A programme that the list already holds is refused with **Programme is already added**.

While the list is empty, the same area also shows the import area for a profile file and a study-plan file. [Profiles and language](/docs/guides/profiles-and-language.md#importing-a-file) describes those files and their confirmations.

![The import area of an empty Structure of studies tab, with Choose file and a drop note naming the JSON profile export, Sisu saved page, Sisu plan PDF and Sisu capture above Copy import script and Export.](/docs/screenshots/structure-empty-import.png)

### Build a plan from nothing

1. On the empty tab select **Add programme**, type `DEMO.PROG` and choose **Fictional Relay Studies Programme**. It offers one version, so it joins the list at once.
2. Read what it brings. The **DEMO.PROG** row holds the card for `DEMO.NOTE.101` (**Fictional Observation Note Writing**) and the nested row **DEMO.LAB** (**Fictional Relay Laboratory Module**).

   **DEMO.LAB** holds the cards `DEMO.SIGNAL.101` (**Fictional Lantern Signal Patterns**) and `DEMO.LAB.201` (**Fictional Relay Laboratory**). The three cards are selected, **DEMO.PROG** shows 15 selected credits and **DEMO.LAB** shows 10.
3. Select the name **DEMO.LAB** to open its drawer. The drawer lists **all required** with the two required courses, then **choose 1** with two rows, `DEMO.GRID.101` (5 cr) and `DEMO.OBS.301` (**Credits unknown**). Nothing under **choose 1** is selected.
4. Select the `DEMO.OBS.301` row. A card for `DEMO.OBS.301` appears under **DEMO.LAB** in the tree. **DEMO.LAB** shows 15 selected credits and **DEMO.PROG** shows 20, each with **Assumed credits used**.

The drawer of **DEMO.LAB** before you choose an option leads with the rule and the credit totals. It holds the **all required** and **choose 1** sections, and ends with **Reset this module**.

![The drawer of Fictional Relay Laboratory Module, showing a 15 to 20 credit range with 10 selected and 0 completed credits, a search field, an all required section with two course rows, a choose 1 section with two unselected course rows including Credits unknown, and Reset this module at the foot.](/docs/screenshots/structure-drawer.png)

**choose 1** is a choice rule. It asks you to pick one of the courses under it, `DEMO.GRID.101` or `DEMO.OBS.301`. **all required** asks for every course under it. A choice rule states how many of its options to choose, such as **choose 1** or **choose at least 1**.

The tree draws only the alternatives you chose, so the card for an option appears after you pick it. In the drawer, select a row to choose it, and select it again to drop it.

The app does not stop you at the number the rule asks for. Drop the old option when you change your mind, or both courses count.

A completed course that loses its place is held in the selection under **Unplaced studies**.

**Credits unknown** means the catalogue gives no credit amount for the course. A total that counts such a course uses the app's assumed credit value and shows **Assumed credits used** once, so a marked total includes an estimate.

Here the assumed value is 5 credits, so `DEMO.OBS.301` counts as 5 and **DEMO.LAB** totals 15 selected credits. If you choose `DEMO.GRID.101` instead, its 5 credits are official. The totals stay 15 and 20, and no row shows **Assumed credits used**.

To see what the plan is missing, compare each row with its rule. Before the choice, **DEMO.LAB** showed 10 selected credits against its 15 to 20 credit target, and its **choose 1** section showed 0 selected credits. The gap and the empty choice section are the missing part.

A required course you take out of a part lowers its row total, and [Resetting a part](/docs/guides/editing-structure-of-studies.md#resetting-a-part) brings the official content back.

For a course that has prerequisites, open its graph in **Prerequisites**. **Find minimum route** lists the courses to take to meet them. **Add all missing courses to structure** adds the missing courses, which appear under **Unplaced studies** when no module holds them. [Exploring prerequisites](/docs/guides/prerequisites.md) covers the graph and the route.

## Reading the tree

Each programme and module is a row. A top-level programme row also carries the **⋯** menu. A row opens expanded and has a control to collapse it.

The right end of the row shows the credits of the courses under it as selected first and completed second, such as `15 | 5 cr`. A module row whose version belongs to another academic year carries a small year tag with that year.

A degree programme added inside another programme or module behaves like a module and carries no **⋯** menu. Its label and its reset and removal wording say **programme**. A bare module at the top level reads **module** and carries the **⋯** menu.

A module or a programme with target credits states that extent as its rule, such as `180 cr`. A rule that pairs a credit target with a choice shows both parts, such as **min 20 cr · choose 1**. A rule whose every part is required reads **all required**.

Each course is a card with its code, name, credits or **Credits unknown**, its active or inactive status, and a **Complete** control. **Complete** marks the course completed at once, without the **Mark completed?** dialog, and every other tab reads the course as completed.

Selecting the card opens the [course menu](/docs/guides/README.md#shared-course-state). A module box is marked completed only in the prerequisite graph.

Where a rule offers alternatives, the tree draws the alternatives you chose. The drawer of a part lists the rule and the alternatives to choose, as the example above shows.

## Choosing an exact module version

A structure holds one exact official version of each module. When more than one version of a programme or module fits the current academic year, the tab asks you to choose one.

- When a programme or a module in the tree needs a choice, a **Choose module version** list appears above the tree. It shows every stored version of that module, the versions for the current academic year first, with the validity bounds, the curriculum periods and the version identity. Select **Select** on one version to record it and read its content.
- When you add a programme or module from **Add programme** or from a drawer and several versions fit the current academic year, the dialog **Choose module version** opens over the search. It lists the same versions with **+ add** on each, and **Cancel** returns you to the search.

While you choose, the saved structure, choices and courses do not change. Each profile holds its own choice, so another profile can select a different version of the same module.

A pick that would select a second version of a module that already holds one is refused with **Another version of this module is already selected** and changes nothing. A version that an imported profile or study-plan file names, and that the catalogue does not store, is shown as an error, and the app chooses no other version in its place.

When the catalogue holds no stored version of a module group, the version list reads **No versions available.** and offers nothing to select.

Removing a programme or module, or a module inside another one, forgets the version you chose for it. Adding that part again applies the same rule: it adds a single version at once, or opens **Choose module version** when several fit.

Every other part preserves its own version. A reset inside a part forgets the versions of the parts it takes out, while the part you reset preserves its version.

A module with no version in the current academic year is offered in its fallback version. That is the first version that begins after that year. When none begins after it, it is the closest version that ended before it.

## Unplaced studies

**Unplaced studies** is the last row of the tree. It holds the selected courses that no programme or module holds, such as a free elective, a course added from a prerequisite route, or a completed course you move out of a module.

A course here is selected in every tab and counts toward no programme or module total.

Use **Add to Unplaced studies** in any course menu to place a course here. The course then shows as a card in that part and leaves this list. An empty list reads **Nothing here yet.**

[Shared course state](/docs/guides/README.md#shared-course-state) describes the menu actions and their notices. [Removing a course](/docs/guides/editing-structure-of-studies.md#removing-a-course) describes moving a completed course out of a module. [Dragging courses and card order](/docs/guides/editing-structure-of-studies.md#dragging-courses-and-card-order) describes placing the course into a programme or module.

A module box in the prerequisite graph offers the same **Add to Unplaced studies**, **Move to Unplaced studies** and **Remove from Unplaced studies** actions for a module, and **Add as a programme** or **Remove as a programme**. [Exploring prerequisites](/docs/guides/prerequisites.md) describes the module box menu.

## Messages about programmes and versions

An empty programme list shows **Add programme** and **Unplaced studies**.

| Message | Meaning |
|---|---|
| **Programme is already added** | Refuses a programme that the list holds, and leaves the picker open for another pick. |
| **Another version of this module is already selected** | Refuses a second version and changes nothing. |
| **No versions available.** | The catalogue holds no stored version of that module group, so the list has nothing to select. |
| **Programme is unavailable** | Appears when a programme cannot be read, as in a replacement with no content to compare. |

An official reference that cannot be resolved shows a note in place of its content, such as **Module not found**, **Course is missing**, **This module has no rule**, or **Unresolved requirement**.

The rest of the plan and your courses do not change.
