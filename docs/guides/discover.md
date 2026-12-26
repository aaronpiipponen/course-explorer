# Discovering courses

The Discover tab proposes courses you can take next, courses like those you studied, and modules that fit your studies.

## Take the next course

1. Open **Discover** and choose **Next courses**.
2. On the **Based on** row, choose the basis for the list, then choose **All covered** or **Partly covered**.
3. Select a row to open its menu, which holds **Open prerequisite graph**, **Add to comparison**, and the structure actions. [Shared course state](/docs/guides/README.md#shared-course-state) says when to use each one.

## The three lists

Discover holds three lists. Each one answers a different question about what to study next.

| List | What it helps you do | What it lists |
|---|---|---|
| **Next courses** | Take the next course | Courses whose prerequisites your basis covers, with the **Required** and **Recommended** meters for the categories the course has. |
| **Recommended courses** | Find a course like those you studied | Courses whose teaching text is close to the courses in your basis, ranked by a **Similarity** meter. |
| **Recommended modules** | Find a module or programme that fits your studies | Modules and degree programmes whose courses teach something close to the courses in your basis, ranked by a **Similarity** meter. |

Use **Next courses** when you need a course whose prerequisites you already meet. Use **Recommended courses** when you want a course related to what you studied. Use **Recommended modules** when you want a whole module or degree programme that fits your studies.

Each list leaves out some courses:

| List | Leaves out |
|---|---|
| **Next courses** | The courses in your basis, and courses that have no course prerequisites. |
| **Recommended courses** | The courses in your basis, and a course that closely duplicates one of them. |
| **Recommended modules** | Every module your structure of studies holds, and every module whose courses have no teaching text to compare. |

The lists are independent, so one course can appear in both **Next courses** and **Recommended courses**.

The tab opens on the list you chose last. If a whole tab or list is missing, [If a tab or list is missing](/docs/guides/README.md#if-a-tab-or-list-is-missing) explains why.

## Set the basis

Every list uses one basis: the courses that count as already covered. To set it, choose a list and use the basis switch on the **Based on** row.

- **Completed** counts only the courses you marked completed. Use it to see what your finished studies let you take.
- **Selected** counts every course in your selection, including the completed ones. Use it to count courses you plan to take as already covered, so they do not count as courses to complete.
- **Custom** counts only the courses in your own list. Use it to explore the surroundings of chosen courses without changing your selection.

The **Based on** row names the basis and counts its courses. The completed and selected bases are the same selection and completion as in every other tab, so [Shared course state](/docs/guides/README.md#shared-course-state) explains how they change.

The first time you choose **Custom**, it copies the basis that was showing. It then holds your own list, which is saved with your profile. Choosing **Completed** or **Selected** leaves that list in place, so choosing **Custom** again brings it back.

A **Custom** basis shows an **Edit basis** chip. Selecting it opens the course list, where typing a name or code narrows the choices. Choose **+ add** beside a course to put it in the list, or **- remove** beside a course already in it. A custom basis helps when you want to explore one course or one module's surroundings without touching your selection.

![The custom basis editor with the query DEMO.LAB.201 in the search field and its tinted row offering to remove the course from the basis](/docs/screenshots/discover-custom-basis.png)

## Coverage and activity

**Next courses** uses one of two coverage modes.

| Mode | What it lists | Order |
|---|---|---|
| **All covered** | A course only when your basis covers every prerequisite requirement of the course. | By name. |
| **Partly covered** | A course when your basis covers at least one required or recommended prerequisite, including a course whose prerequisites are all covered. | Most required coverage first, then most recommended coverage, then name. |

The mode belongs to **Next courses** alone. A course whose prerequisites are all covered appears under both modes.

The example dataset uses invented courses. Mark DEMO.SIGNAL.101 (Fictional Lantern Signal Patterns) completed and open **Next courses** on **Completed**.

- **All covered** lists DEMO.LAB.201 (Fictional Relay Laboratory) alone. DEMO.LAB.201 accepts DEMO.SIGNAL.101 or DEMO.GRID.101 as its prerequisite, and DEMO.SIGNAL.101 is completed.
- **Partly covered** lists DEMO.LAB.201 at a **Required** meter of 100% and DEMO.OBS.301 (Fictional Observation Relay Practice) at 50%. DEMO.OBS.301 requires both DEMO.LAB.201 and DEMO.SIGNAL.101, and DEMO.SIGNAL.101 covers one of those two.

The **Required** percentage shows the share of the best-covered prerequisite option in that category that your basis covers. On DEMO.OBS.301 the 50% means DEMO.SIGNAL.101 is covered and DEMO.LAB.201 is not. The course qualifies for **Partly covered** and not for **All covered**. A percentage near 100% means the course is nearly ready. A lower percentage shows a prerequisite you have not covered.

Marking DEMO.LAB.201 completed as well leaves only DEMO.OBS.301 in the list, at a **Required** meter of 100%, so DEMO.OBS.301 appears under **All covered** too.

![The Next courses list in Partly covered mode with DEMO.SIGNAL.101, DEMO.GRID.101 and DEMO.NOTE.101 completed as the basis, showing DEMO.LAB.201 at a Required meter of 100% and DEMO.OBS.301 at 50%](/docs/screenshots/discover-next-courses.png)

Each next-course row carries a **Required** or a **Recommended** meter only for a category that holds course prerequisites. **All covered** shows no meters, because satisfying a choice requirement can cover fewer than all its alternatives.

Select a row and choose **Open prerequisite graph** to see which prerequisite is missing and what that prerequisite needs. [Exploring prerequisites](/docs/guides/prerequisites.md) explains the graph.

The **Selected** filter narrows **Next courses** and **Recommended courses**:

- **Any** shows every row.
- **Selected** shows your selected courses.
- **Not selected** shows the courses outside your selection.

It is absent on **Recommended modules**.

**Active only** starts on and appears on every list. While it is on, only active courses are proposed. Turn it off to include inactive courses.

An inactive course that you selected or completed counts as covered either way.

On **Recommended modules**, **Active only** leaves out a module whose courses are all inactive. It shows a module with at least one active course.

## Read a result row

A course row shows:

- its course code and name
- its credits or **Credits unknown**
- an **active** or **inactive** label
- a **completed** or **selected** badge when the course belongs to your sets

A module row shows the module type, its code, its name, its credit amount when stated, and one **Similarity** meter.

**Recommended courses** ranks courses by how close each course's teaching text is to the teaching text of the courses in your basis. Its **Similarity** meter shows that closeness to the whole basis. A course that closely duplicates a basis course is left out.

Both Recommended lists carry the note **Similarity analysis is based on official teaching text and derived translations**. A **Similarity** meter on **Recommended courses** shows **Teaching text includes derived translations** when the comparison uses a translation on either side.

![The Recommended courses list with DEMO.NOTE.101 as the completed basis and DEMO.LAB.201 at a Similarity meter of 41%](/docs/screenshots/discover-recommended.png)

**Recommended modules** ranks modules and degree programmes by how close the teaching texts of their courses are to your whole basis. The **Similarity** meter measures the module's courses taken together, and the closest matches show near 100%.

A module has no teaching text of its own, so its row shows no description or learning outcome.

The **Type** choice offers **Module**, **Programme**, **Grouping** and **Any**, and starts on **Module**. It narrows the list without changing the basis.

In the example dataset, complete DEMO.GRID.101 alone and open **Recommended modules**. The list shows the module DEMO.LAB, Fictional Relay Laboratory Module, because its courses teach close to what DEMO.GRID.101 teaches. Open its menu and choose **Show courses** to judge whether it suits you before you add it.

![The Recommended modules list with DEMO.GRID.101 as the completed basis, showing the module DEMO.LAB with its credits and a Similarity meter of 78%](/docs/screenshots/discover-recommended-modules.png)

| Mark | Meaning |
|---|---|
| **inferred** | On a **Next courses** row, inferred prerequisites or an inferred equivalence group brought the course onto the list. The rest of that row is official course data. |
| **selected** | The course is in your selection but not completed. |
| **completed** | You marked the course completed. |

Module rows carry none of these marks. The [Development logs](/docs/experiments/README.md) describe the analysis and its limits.

Select a row to open its menu:

- **Open prerequisite graph** opens the course in the [Prerequisites](/docs/guides/prerequisites.md) tab.
- **Add to comparison** puts the course in a [Compare](/docs/guides/compare.md) slot.
- The structure actions add the course to your selection and your structure of studies, or move it there, as [Shared course state](/docs/guides/README.md#shared-course-state) lists.
- On a module row, the module menu holds **Show courses** for its member courses, its structure actions, and the Discover actions.

## Open Discover from a course or module

A course menu or a module menu opens **Discover** with a ready basis through three actions.

- **Similar courses** opens **Recommended courses** with the course as the custom basis.
- **Similar modules** opens **Recommended modules** with the same basis.
- **What this opens** opens **Next courses** in **Partly covered** mode with the same basis.

On a module menu the basis holds every course the module holds, the same list **Show courses** shows.

The action leaves your selected courses, completed courses and automatic bases as they are. When you have edited the custom list by hand, the action first asks **Replace your custom basis?**.

- **Cancel** leaves your list as it is.
- **Replace** uses the action's course set.

Otherwise the action replaces the custom list without a question.

A bottom notice names the custom basis it set, for example **Custom basis: DEMO.LAB.201**, with **Undo** beside it. [Undoing a change](/docs/guides/README.md#undoing-a-change) covers what Undo returns.

On DEMO.LAB.201, **What this opens** opens **Next courses** in **Partly covered** mode with DEMO.LAB.201 as the custom basis. The list holds DEMO.OBS.301 at a **Required** meter of 50%.

![The Discover tab after What this opens on DEMO.LAB.201, showing Next courses in Partly covered mode with the custom basis, the DEMO.OBS.301 row at a Required meter of 50% and the Custom basis: DEMO.LAB.201 notice with Undo](/docs/screenshots/discover-what-this-opens.png)

## When a list is empty

Each empty list states why it is empty.

| List | Condition | What it shows | What to do |
|---|---|---|---|
| Any list | Under **Completed** or **Selected**, the chosen basis holds no courses | **Select or complete courses in any tab to get suggestions.** | Complete or select a course. |
| Any list | Under **Custom**, the chosen basis holds no courses | **Add a course to the custom basis to get suggestions.** | Add a course to the custom basis. |
| **Next courses**, **Recommended courses** | Nothing qualifies, without a narrowing setting | **No course matches these options.** | Change the basis. |
| **Next courses**, **Recommended courses** | Nothing qualifies, with a narrowing setting | Names the settings that narrow the list, for example **Nothing matches these settings. Consider changing Active only or Not selected.** | Change the named settings. |
| **Recommended modules** | **Active only** is off and no module is close enough | **No module is close enough to your basis to be recommended.** | Change the basis. |
| **Recommended modules** | **Active only** is on and no module matches | Names **Active only** as the setting to change, not **Type**. | Turn **Active only** off. |
| **Recommended modules** | The **Type** choice leaves no row | Names **Type**. | Choose another **Type**. |
| **Recommended modules** | Every close module is already in your structure of studies | **The closest modules are already in your structure of studies.** | Changing the basis or the module **Type** can fill the list again. |

If a list fails to load, a notice appears in its place.
