# Exploring prerequisites

The Prerequisites tab shows what a course requires and the route to it with the fewest new credits.

## Open a course

1. Open the **Prerequisites** tab.
2. Select **Choose course**.
3. Type part of a course name or a code. **Active only** decides whether inactive courses appear in the list, and it is the same setting as the graph's **Active only**.
4. Select a course. Its requirements open in a drawing with the course at the top.

A course menu anywhere in the app also holds **Open prerequisite graph**, which opens that course at the top of the drawing. With a graph open, **Change** picks another course and **Recenter** brings the drawing back to the course at the top.

On a phone, the root course button in **Graph options** opens the picker.

![The Prerequisites tab with DEMO.OBS.301 at the top of the drawing, its AND group leading to DEMO.LAB.201 and DEMO.SIGNAL.101, and its OR group below DEMO.LAB.201 leading to DEMO.SIGNAL.101 and DEMO.GRID.101, with the Completed, Selected, Recommended, Active only and Inferred controls above and Find minimum route at the top left](/docs/screenshots/prerequisite-graph.png)

## Read the drawing

The drawing runs from the course at the top down through everything that course requires.

- A course box shows the course code and name, its credits or **Credits unknown**, and an **active** or **inactive** label. It carries **Complete** and **Exclude**.
- An **AND** box joins requirements that all must be met.
- An **OR** box joins requirements of which one is enough.
- A module box names the module and the number of courses it holds. Its own rules are not drawn, and selecting the box opens its menu.
- **Show courses** lists the member courses, and **Add all module courses to structure** adds them to your selection and structure of studies.
- A module inside another module joins the outer module's list. A module version from another year carries a small tag with its academic year.

A course that several requirements need appears as one box, and its credits count once in a route.

A completed course box is tinted green, an excluded box red, and an inactive course box is drawn fainter. The course at the top is highlighted.

The example dataset uses invented courses. Mark DEMO.SIGNAL.101 (Fictional Lantern Signal Patterns) completed and open **Open prerequisite graph** for DEMO.OBS.301 (Fictional Observation Relay Practice). The drawing shows:

- DEMO.OBS.301 at the top
- an **AND** box below it with two branches, DEMO.LAB.201 (Fictional Relay Laboratory) and DEMO.SIGNAL.101, because DEMO.OBS.301 requires both
- an **OR** box below DEMO.LAB.201 joining DEMO.SIGNAL.101 and DEMO.GRID.101 (Fictional Relay Grid Foundations), because either course meets DEMO.LAB.201
- DEMO.SIGNAL.101 as one shared box on both branches, tinted as completed
- DEMO.OBS.301 showing **Credits unknown**

To take DEMO.OBS.301 you need DEMO.LAB.201 and DEMO.SIGNAL.101. DEMO.SIGNAL.101 is completed, and it also meets the OR requirement under DEMO.LAB.201. The only missing course is therefore DEMO.LAB.201.

**Complete** on a course box marks the course completed in every tab. Selecting **Completed** again clears the completion.

For a course outside your selection, **Complete** opens **Mark completed?**. [Shared course state](/docs/guides/README.md#shared-course-state) describes both outcomes.

Only a module box carries a completion mark in the graph. **Complete** on a module box settles that module requirement for the drawing and the route without completing any course.

A module your own courses satisfy shows **fulfilled**. A module you mark yourself shows **Completed**.

A shared module box that stands for several requirements carries one mark for all of them. Setting its completion or exclusion mark clears the other. Select **Completed** again to clear the mark.

When the route basis is **Selected**, a course covered through your selection rather than through completion is highlighted.

## Find the minimum route

The minimum route is the set of courses that meets the requirements with the fewest new credits. Courses in your basis cost nothing and skip their own prerequisites. A course that several branches need counts once.

1. Set the course at the top and the graph options as the route should use them. The route uses the same course, options, marks and basis as the drawing.
2. Select **Find minimum route**.
3. Select **Expand** in the route panel to list the courses to complete.
4. Select **Add all missing courses to structure** to put those courses in your structure of studies.

After **Find minimum route**, the drawing lights the whole route and fades everything outside it. A completed course and its connections are never lit.

On the example drawing with no completed courses, the route adds DEMO.LAB.201 and DEMO.SIGNAL.101 for **10 cr new · 10 cr full route** with the tag **exact**. It lights the DEMO.SIGNAL.101 branch of the OR group while DEMO.GRID.101 is faded.

![The drawing after Find minimum route on DEMO.OBS.301 with no completed courses, showing 10 cr new and 10 cr full route, the exact tag, the lit route through DEMO.LAB.201 and DEMO.SIGNAL.101, and DEMO.GRID.101 faded](/docs/screenshots/minimum-route.png)

With DEMO.SIGNAL.101 completed, select **Find minimum route** on DEMO.OBS.301. The panel shows **5 cr new · 10 cr full route** with the tag **exact**. **Expand** lists one course, DEMO.LAB.201, above **Add all missing courses to structure**.

DEMO.LAB.201 costs five new credits. The 10 cr full route also counts the completed DEMO.SIGNAL.101, which covers the OR requirement under DEMO.LAB.201. The opened course's own credits do not enter the totals, so **Credits unknown** on DEMO.OBS.301 adds no assumed value here.

A course that the route counts with no stated credits counts at an assumed value. The panel shows **Assumed credits used** beside the tag, so that part of the total is an estimate. The plain drawing shows the same caption when a module or credit requirement counts such a course.

![The expanded route panel for DEMO.OBS.301 with DEMO.SIGNAL.101 completed, showing five new credits and a full route of 10 cr, the exact tag, the DEMO.LAB.201 row and the Add all missing courses to structure button](/docs/screenshots/minimum-route-expanded.png)

An **exact** route has the fewest new credits the rules allow, so you can plan on its total. An exact route that adds nothing shows **Nothing new**.

The expanded list holds the courses to complete and any credit amount that the official data does not break into courses on its own row. A course in your selection but outside the chosen basis carries a **selected** badge. Select **Expand** to see the list and **Collapse** to hide it.

The last two steps add the route to your plan. **Add all missing courses to structure** adds every route course that is not in your selection and reports how many it added in a bottom notice.

When every route course is already in your selection, the notice shows **No courses added. Selection unchanged.**

The courses appear in **Structure of studies**, under [**Unplaced studies**](/docs/guides/structure-of-studies.md#unplaced-studies) when no module places them. The action works whether or not the programme list holds a programme.

A notice that added courses carries **Undo** beside it, as [Undoing a change](/docs/guides/README.md#undoing-a-change) explains.

### What a route result means

The tag in the panel tells you how far to trust the route or why no route was found.

- **exact**: The panel shows the new and full credits, the courses under **Expand**, and **Nothing new** when the route adds nothing. The route has the fewest new credits the rules allow, so plan on its total.
- **approximate**: The panel shows the new and full credits, the courses under **Expand**, and the note **Not guaranteed to be the minimum.** The route is a valid route from a quicker search because the exact search was too large. It meets the requirements but may cost more than the cheapest route. Use it as a plan, or turn off **Recommended** or **Inferred**, or turn on **Active only**, and calculate again for an exact route.
- **timeout**: The panel shows the line **The exact search was too large and the approximation gave up.**, the note **No route or total is available.**, and no route. No plan from this search. Turn off **Recommended** or **Inferred**, or turn on **Active only**, and try again, or choose another course.
- **unresolved**: The panel shows the line **Some requirements cannot be resolved:** and each unresolved requirement with its reason. No route or total is available. Some requirements cannot be resolved to courses, so the app cannot plan the route. Check those requirements in the official study guide before planning the course.
- **no solution**: The panel shows the line **No route meets every requirement.**, the note **Blocked requirements:**, and each blocked requirement with its reason. No route or total is available. No set of courses meets the requirements under these options. The blocked list names the cause. Remove an exclusion or turn **Active only** off if that is the cause, and otherwise the course cannot be reached this way.
- **shortfall**: The panel shows the new and full credits, the courses under **Expand**, the note **A module rule is only partly met with active courses:**, and each short module rule with its achieved and required count or credits. A partial route, only as large as active courses allow. Turn **Active only** off to include inactive courses, or treat the module requirement as one that active courses cannot meet.

The route is temporary and is not saved. The plain drawing returns when you:

- select **Clear minimum route**
- open another course
- change **Completed** or **Selected**
- change **Recommended**, **Inferred** or **Active only**
- change your selected or completed courses
- mark or exclude a box
- leave the **Prerequisites** tab

Returning to an earlier choice does not bring the route back. Select **Find minimum route** again to calculate a fresh route.

## Graph options

The graph options decide what the drawing shows and what the route counts. On a phone, the settings control over the drawing opens **Graph options** with the same settings.

The basis options choose which courses count as covered.

- **Completed** counts only completed courses. Use it to measure work from finished courses.
- **Selected** counts every selected course, including completed ones. Use it to count selected courses as covered, so the route does not count them as new credits. Under **Selected**, a selected course that is not completed is highlighted in the drawing.
- **Recommended** adds recommended prerequisites to the drawing and the route. Required and recommended prerequisites draw with the same line style. Turn it on to see what a course advises as well as what it requires.
- **Inferred** adds prerequisites found by analysis of teaching text to the drawing and the route. Turn it on to see a possible path that the official requirements do not state. Turn it off to see the official requirements alone.
- **Active only** leaves inactive courses out of the drawing and the route. Your selected or completed inactive courses and the opened course appear either way. Keep it on for current study. Turn it off to include other inactive courses.

The course picker uses the same **Active only** setting, so changing it there also changes the drawing and the route.

**Recommended** and **Inferred** work independently. An inferred recommended prerequisite appears only when both are on. The [Discover tab](/docs/guides/discover.md#set-the-basis) uses the same **Completed** and **Selected** options as its basis.

## Official and inferred prerequisites

> [!IMPORTANT]
> Official prerequisites are the ones the university publishes. Prerequisites found by analysis of teaching text appear only while **Inferred** is on, and a course reached only through analysis carries the **inferred** mark.

A course that both an official requirement and an inferred prerequisite reach is drawn as official and carries no mark. A connection is dashed only when every relationship it stands for is inferred.

When inference is on, a course that analysis treats as interchangeable with a prerequisite can appear beside it as an alternative that also meets the requirement. Turning **Inferred** off leaves the official drawing and the official route calculation.

The [Development logs](/docs/experiments/README.md) describe the analysis and its limits.

## Exclude a course or a module

1. Select **Exclude** on a course box or a module box.
2. The box shows **Excluded**, and no route passes through it.
3. Select **Excluded** again to remove the exclusion.

> [!WARNING]
> An excluded course never counts as covered, and no route passes through it. The drawing shows the excluded course and its own prerequisites, and those prerequisites can contribute through another branch. Excluding the opened course leaves no route.

## When a graph does not appear

A drawing that shows only its root carries a notice such as **No prerequisites with these options. Consider turning Recommended on.** The notice names the settings that could hide a prerequisite, such as **Recommended**, **Active only** and **Inferred**, and lasts until the drawing changes.

Turn on a hidden category or turn **Active only** off to bring those prerequisites into the drawing. With no setting left to change, the notice reads **No prerequisites with these options.**

If a drawing is too large, the tab shows **This prerequisite graph is too large to draw.** and a tip that names the settings to change, such as turning off **Recommended** or **Inferred**, or turning on **Active only**. Change those options to see the drawing.

The route works from the same requirements.

When the graph is too large to calculate, the tab shows the same message and tip without the **Find minimum route** button. Change the course or the options, or turn off **Recommended** or **Inferred** and turn on **Active only**, then try again.

If a graph fails to load, a notice appears in place of the drawing. A failed route calculation shows its notice in the route panel.

If the **Prerequisites** tab is missing, [If a tab or list is missing](/docs/guides/README.md#if-a-tab-or-list-is-missing) explains why.
