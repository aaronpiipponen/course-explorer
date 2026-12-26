# Prerequisite graph view

The prerequisite graph view draws one course's requirement tree from the server report and offers a temporary minimum route beside the drawing.

## The graph input and the route input

The pane keeps one complete snapshot of the profile inputs. It holds the graph root, the selected, completed and excluded courses, the **Recommended** toggle, the **Inferred** toggle on a site that serves inference features, the activity scope, the basis, and the marks placed on graph nodes.

The basis is the set of courses that counts as already covered. The **Route basis** control switches between the completed courses and every selected course. A completed course is always selected, so it is part of either basis.

The explicit route calculation combines that complete snapshot with the solver structure of the held graph report.

The graph read takes only its structural subset: the root, the selected and completed course sets, the two category toggles and the activity scope. Its course sets serve one purpose, the retention of selected or completed inactive courses under **Active only**. The request carries no basis, exclusions or marks.

The box states belong to the browser. The pane evaluates them from the held report and the live snapshot, so completing, excluding, marking or changing the basis updates the drawing at once without a graph request.

The drawing and the explicit route describe the same requirement set, because the calculation reads the solver structure of the held report. [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md) states what the graph read compiles and returns, and [Minimum route](/docs/backend/prerequisites/minimum-route.md) states what the calculation produces.

## When the pane reads

With no [graph root](/docs/reference/glossary.md#prerequisites-and-routes), the pane shows a prompt and **Choose course**. **Change** beside the root opens the same picker.

The picker narrows courses by name or code from the cached full official catalogue, honors the activity scope locally, and opens the chosen course as the root.

The **Active only** control sits inside the filter bar at its right on a desktop viewport and below the field at 680 px and below. It is the graph's own **Active only** setting, so changing it in the picker changes the drawing and the route.

The graph read runs only while the **Prerequisites** tab is open. Closing the tab cancels a pending read and drops its report. Every successful report stays in the app-level read cache.

A structural input the cache holds is shown again with no request when the pane reopens, when another tab is opened, or when the profile changes. A structural input the cache does not hold asks the server. A report that arrives after its request was canceled is dropped.

A change of root, of the **Recommended** or **Inferred** toggle, of the activity scope or of the retained inactive set asks for another drawing. While the activity classification is pending the pane holds the drawing it shows, and a summary failure is shown as a read failure.

Completing or uncompleting an inactive course that is already retained changes no drawing. With **Active only** off, a change to either course set causes no graph read at all. [Graph layout](/docs/frontend/graph-layout.md#the-hooks-and-the-graph-key) states the key that decides the read and the summary read that classifies a selected course's activity.

A refresh of the same root or a change of root leaves the last successful drawing on screen while the next report is on its way, then animates into the new drawing.

A drawing that holds its root and no connection shows the persistent bottom notice **No prerequisites with these options.**, so the lone root does not read as a failed load. The notice adds a **Consider turning …** clause for each setting that could still be hiding a prerequisite, in the order **Recommended**, **Active only** and **Inferred**:

- it suggests turning **Recommended** on while it is off
- it suggests turning **Active only** off while it is on
- it suggests turning **Inferred** on while it is off on a site that serves inference features

With nothing left to suggest it shows the sentence alone. The notice stays until the drawing changes or the pane leaves the view.

**Find minimum route** is disabled until the report of the current inputs has arrived. Changed structural inputs or a changed root disable it again until their report arrives.

## What the server decides and what the browser draws

The report supplies the drawing's requirement structure and the diagnostics that locate each unresolved requirement and each ignored source part. It states:

- which course, module and connector nodes exist
- which node is the root
- which nodes are drawn as inferred
- which courses a module collects

It also groups every relationship that shares both endpoints into one connection, so the drawing shows one connection for each reported entry.

The browser computes each box's state from that report and the live profile state, so a mark, an exclusion and the basis reach the drawing without a server read.

The browser also chooses where the drawing goes. It lays the nodes out to fit the pane, routes the connections between them, and animates a change of arrangement. The report is the only source of which requirements exist and of every located reason.

The stage holds the route control, the drawing and the route panel.

At 680 px and below the stage fills the pane from the top of the window to the bottom bar, and the drawing fills the stage:

- A settings pill floats at the top right of the drawing and shows the root code beside the options icon that opens the **Graph options** sheet.
- A rail below it holds Recenter and the two zoom controls.
- The route control is a pill 12 px above the pane bottom.
- The route result opens in a sheet over the bottom of the drawing.

From 681 to 760 px the shell is the phone shell and the drawing follows its 681 to 760 rules: the controls sit in flow and the route result occupies its stack.

The route decision is a local browser calculation. **Find minimum route** starts one disposable worker over the held solver structure and the live snapshot, and the pane lights and lists what the worker returns. No server route request exists. Route outcomes and their meaning are stated in [Minimum route](/docs/backend/prerequisites/minimum-route.md).

The diagram follows the graph report and the live inputs into the browser calculation.

![The live profile inputs supply the graph read's structural subset, and the read returns one graph report carrying the solver structure, the drawing, the drawing allowance, the serving dataset identity, the allocation limit and the assumed course credits. A graph that needs more pieces than the compile limit is refused with no solver structure, drawing or route. The graph report feeds the solver structure to the browser worker and draws the graph, a successful route joins the read cache and becomes the route result, and the route result lights the drawing and fills the route panel.](/docs/diagrams/graph-view-flow.svg)

## The root and shared nodes

The graph root is the course whose prerequisite graph is open. On desktop the pane shows its official code and name, **Change**, and **Recenter**. **Recenter** returns the view to the root, and it is available while the report allows a drawing.

From 1200 px up, the controls above the drawing and the root row stay on one line. Every control keeps its label and rendered size. The root chip may shrink, and the root name ends in an ellipsis with the full code and name in its title.

At 680 px and below the pane fills the height between the top of the window and the bottom bar. A settings pill that floats over the drawing shows the root code and opens the **Graph options** sheet, and the drawing reaches the top of the screen behind it.

The sheet begins with one full-width root button that shows the course code, the course name on one line with an ellipsis, and a swap icon. The whole button opens the root picker. The sheet then holds:

- the titled, centered **Basis** group with the route basis switch
- the titled, centered **Show** group with **Recommended**, **Inferred** on a site that serves inference features, and **Active only**

The **?** control sits at the bottom right of the sheet.

A **?** drawer nested in the sheet takes the first Escape, and a second Escape closes the sheet and returns focus to the header trigger. The sheet closes when the window leaves the phone width and returns closed. A sheet closed because the tab changes closes without moving focus to its hidden trigger.

The rail at the top right renders at 680 px and below, with **Recenter**, **Zoom in** and **Zoom out** as 44 by 44 px buttons. Recenter centers the root with 72 px clear above it, and the two zoom controls use the drawing's own 0.15 to 2.2 range. From 681 px up **Recenter** is a button in the root row beside **Change**, and the drawing zooms through scroll and pinch gestures within the same range.

One canonical course is one node. A course that several requirements need is drawn once, with its own requirements drawn once, and only the root carries the root mark. Identical drawn structure under one owner is drawn once for every box kind, including a logical join, a module or degree node and an unresolved reason.

The connections that reach and leave the shared node carry every relationship's own fact. Each relationship member is selected by the calculation piece that owns it. A graph-only mark on the shared box covers every calculation piece it represents. The first drawing of a root is centered on it.

## Course, module and connector nodes

Every node in the drawing has one kind, and the kind decides what the node shows and which controls it carries.

| Node | Shows | Controls |
|---|---|---|
| Course | The official code, name, credits (or **Credits unknown**) and activity state of the course | Opens the shared course menu, and marks the course **Completed** or **Excluded** |
| Module | The label **module**, the module's official name, and the count of its collected member courses, with **fulfilled** when its courses meet it, and a small tag with an academic year when the module version of another year is used | Opens the module menu, and marks the module node itself |
| Join | An **AND** or **OR** join | None |
| Reason | A located reason for a requirement that cannot be resolved | None |

An unselected course is completed after one confirmation.

Opening a course sheet pans the drawing so the tapped node sits above the sheet, and the zoom, the marks and the graph inputs keep their values.

At 680 px and below a course or module name stays on one line with an ellipsis. The phone stylesheet uses the base footprint as a minimum and takes the tallest measured height of each kind, so all course boxes share one height and all module boxes share one height.

### Module boxes and their menus

Selecting the body of a module box opens the module menu. Its title entry shows the module's type, its code and its name.

**Show courses** opens an overlay in the style of the Discover basis list. The overlay header holds **Add all module courses to structure**, and the overlay shows the member count and one course row per official member course. On a phone the header's top row holds **Add all module courses to structure** and **Close**, with the module name in full beneath that row. Its course rows share the picker result rows' hover highlight.

A module nested inside another module contributes its courses to the outer module's list, so one module box lists the flattened set.

The menu offers the Discover actions, the Unplaced studies action and the programme action that the module's place in the structure allows, then **Show courses**. A module with a stored catalogue version has these structure actions. While the module host loads, **Add to Unplaced studies** and **Add as a programme** show disabled. Only a module with no stored catalogue version shows the Discover actions and **Show courses**, and no structure action.

**Similar courses**, **Similar modules** and **What this opens** open **Discover** with the same member list as the custom basis. A course that the drawing reaches outside its module draws its own course box with its own prerequisites.

The module box is one node and its rule tree is not drawn. A member's external prerequisite attaches to its module box, a whole-module prerequisite draws that module's box, and two modules that share a member each show their own connection to the member's external prerequisite.

The add-all action reports the number of courses the write added in the shared bottom notice, or that every member is already selected. That notice links **Unplaced studies** to that list.

### Ignored parts and connections

The ignored parts are the ones [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md#unresolved-requirements-and-ignored-parts) describes. They draw no box. The drawing shows only course, module, AND, OR and unresolved boxes.

The graph help lists each one with its kind and the module or course it belongs to. The graph help also carries one general paragraph about a module version from another year.

A connection is dashed only when every relationship it stands for is inferred, so a connection that also stands for an official [prerequisite](/docs/reference/glossary.md#prerequisites-and-routes) is solid. Required and recommended relationships draw with the same line style.

A course node that only inferred occurrences reach carries the **inferred** mark and a distinct outline, and one that an official occurrence also reaches is drawn as official, so an official prerequisite is never shown as inferred. On a site that serves no inference features the drawing shows the official prerequisites alone and no course box carries the **inferred** mark.

### Hovering and opening a box

Hovering or opening a course lights the paths to all its direct parent courses and all its direct prerequisite courses through the boxes between them. Hovering or opening an AND or OR join or a module box lights upward to its nearest course parent on each incoming branch and downward to every nearest course child. The walks reach no box beyond that boundary. [Graph layout](/docs/frontend/graph-layout.md#the-graph-model) states the two directional walks that decide it.

## Marks on the graph

A mark appears with the control that sets it, because the browser evaluates the drawing's box states from the profile's own course and node state. No graph request carries a mark.

- A course node's completion writes the shared course sets, so a course marked [completed](/docs/reference/glossary.md#browser-app) in the graph reads as completed in every other tab. A selected course completes at once and changes its box tint. An unselected course completes after one confirmation that adds it to Unplaced studies and shows the added notice whose **Unplaced studies** words open that list. Removing a completion from the node changes the tint alone.
- A course node's exclusion is a prerequisite setting of the profile. The drawing marks it locally, and the explicit route calculation carries it: an [excluded course](/docs/reference/glossary.md#prerequisites-and-routes) never counts as covered and no route passes through it, while the drawing shows the course and its own prerequisites.

A module box carries marks with these rules:

- A module box carries [node marks](/docs/reference/glossary.md#prerequisites-and-routes) keyed by the box's own scoped identity, never by a course.
- A box may stand for several calculation pieces, and one saved key covers every one of them.
- A saved key whose box the drawing does not include applies again when the box returns.
- The drawing applies a box mark locally, and only the explicit route calculation also consumes the saved keys, so completing or excluding a module rule does not complete or exclude any course.
- Marking a box as completed clears its exclusion, and excluding it clears its completion.

## The minimum route panel

**Find minimum route** starts one disposable browser worker for the held structure and the same inputs as the drawing. On desktop the control holds its place in the pane. At 680 px and below the control is a pill 12 px above the pane bottom, 12 px from each side and 48 px tall.

The visible result lives with the pane. A change to the root, the basis, the toggles, the activity scope, the course sets or the marks on the graph clears it back to the plain drawing. So does the pane leaving the view. Clicking the **Clear minimum route** control again clears it as well.

Returning to earlier inputs shows the plain drawing again, and only another explicit click shows a held value. While the calculation runs, the control and the panel read **Calculating…** and the connections dim. [Minimum route](/docs/backend/prerequisites/minimum-route.md#repeated-calculations) states the cache the outcome joins, its key and the repeat-click rule.

A result lights the whole uncompleted route. Every course still to be completed and the connector boxes and connections joining them to the root are lit in order from the root outward, and everything else is dimmed. [Minimum route](/docs/backend/prerequisites/minimum-route.md#the-panel-and-the-graph) states which boxes and connections light and what counts as completed.

The panel header reads the new credits beside the full route credits. An outcome with no total shows the outcome name there. The panel shows **Assumed credits used** once when the calculation used the configured assumption. An exact route whose new credits are zero reads **Nothing new**.

The route is listed row by row under **Expand** and **Collapse**. A course the route adds carries the **selected** mark while the profile holds it outside the basis, and the unexpandable content the route charges is listed too.

Every lit route box belongs to a selected connection on the way to a course still to be completed. The panel names the problems a result locates, including each credit obligation the route charges. The root always lights while the route has work, including when no new course is needed.

A route lights one chosen drawn occurrence per alternative, so two equal-cost alternatives do not both light. A route that needs two occurrences at once lights both. The calculation, the credits, the route rows and the public facts do not depend on which occurrence the drawing chooses.

On desktop the route panel sits in a bordered, rounded card at the right of the drawing. The card is at most three quarters of the pane high.

At 680 px and below the route result is an inset sheet 8 px from each side, at most 46 percent of the viewport height and 420 px, and it grows upward to fill the tab area above the bottom bar. The course rows of the route card and the phone route sheet share the picker result rows' hover highlight.

The expanded sheet has a fixed header, a scrolling course list, and a fixed **Add all missing courses to structure** control while the expanded list has missing courses.

The compact strip and the expanded sheet are one drawer with the same box, width, bottom, padding and border. Only the height and top change.

The header is identical in both states, top to bottom: the status row with the **Clear** control only with the result, the full credit summary, then the note. A collapsed result with a note keeps the sheet's own 8 px bottom inset with no extra content padding. Only the **Expand**/**Collapse** label crossfades.

While the sheet's rectangle moves, the foot travels with the sheet's bottom, and the header stays opaque. The graph's settings pill, the Recenter and Zoom rail and the route control stay hidden and return when it settles.

The settings pill and the zoom rail fade back over 200 ms, and the route control fades when the route panel closes. The phone rows omit the credits and carry the completion or selection mark beside the activity mark at the right.

A **Clear** control in the header clears the route. The lit path is visible above the sheet, and a drag or a pinch on the drawing above the sheet pans or zooms it.

The purple glow is drawn around that card. Before the list expands, the card measures a hidden copy of itself in the final open layout to decide whether the list scrolls.

- A list that fits uses the card's full width and shows no scrollbar at any frame of the fold.
- A list that overflows reserves the thin purple scrollbar from the first frame, keeps its thumb through the fold, and scrolls. Its rows keep their equal left and right gaps.

**Expand** and **Collapse** fold the list and the foot together. A calculating card keeps its compact header, and the 8 px gap below a header with a note applies in both states. A route that clears folds its rows away with the normal closing motion, and the frame fades with the closing card so no purple border remains.

On the phone the sheet folds its own rectangle between the compact strip and the expanded sheet in one motion, with the rows clipped by the folding sheet. The header stays opaque through the fold. Collapsing a long route clips the list's divider lines and the foot smoothly out with the shrinking list, so no line remains at the compact strip.

**Clear** drops the route and folds an expanded sheet from expanded to gone in one continuous motion with no stop at the compact strip. **Add all missing courses to structure** folds the sheet away, then adds the missing courses.

**Add all missing courses to structure** adds the route's new courses to Unplaced studies and reports the number it added in the shared bottom notice, or that every route course is already present.

The panel names each blocked or unresolved requirement above the course list. A located reason appears under an entry when it adds information, such as an inactive course or a missing module, and it is omitted when the outcome already states it, as with an excluded course or an oversized search. An active-only shortfall lists each deficient module rule with its achieved and required count or credits.

A plain graph whose box evaluation counts a course at the configured assumed credit value shows the same **Assumed credits used** caption, and a shown route uses the panel caption instead. Those entries are visible while the course list is collapsed.

The outcome decides what the panel says, and the drawing follows the outcome:

| Outcome | The panel and the drawing |
|---|---|
| **Exact minimum route** | The route rows, the new and full credits, and the lit path. |
| **Approximate route** | The same, with a note stating that the route is not guaranteed to be the minimum. |
| **No route found** | The top line states that the exact search was too large and the approximation gave up. A note states that no route or total is available, the root failure is listed, the root is marked **timeout**, and there are no rows. |
| **No route exists** | The top line states that no route meets every requirement, a note reads **Blocked requirements:**, one entry follows for each blocked requirement, and the blocked nodes are lit. |
| **Route unresolved** | The top line states that some requirements cannot be resolved, one entry follows for each unresolved requirement, with those nodes lit and no rows. |
| **Shortfall** | The route rows, with a note stating that a module rule is only partly met with active courses, and one entry for each deficient module rule. |

## A drawing that is too large

`PREREQUISITE_GRAPH_MAX_ELEMENTS` in `config/web.toml` sets the largest number of drawing elements, counted as every node plus every edge, and the example sets 500.

When the report states that the drawing is refused, the pane names the element count of the drawing against the limit and suggests the controls that shrink it. It draws no nodes or connections, while the route works from the solver structure.

On a site that serves inference features the suggestion is **Tip: turn off Recommended or Inferred, or turn on Active only, to shrink the graph.** On a site that serves none it is **Tip: turn off Recommended, or turn on Active only, to shrink the graph.**

The refusal concerns the drawing alone. **Find minimum route** and its panel stay in place, and the calculation reads the same solver structure and returns the same route either way.

The drawings allowed and refused at the 500-element limit are measured in [Graph report payload and projection](/docs/experiments/graph-and-route-algorithms/graph-report-payload-and-projection.md#drawing-allowance).

## A graph that is too large to compile

A graph read whose compiled calculation needs more pieces than `PREREQUISITE_GRAPH_MAX_COMPILED_PIECES` is refused with status 422 and reason `graph_too_large`. The pane shows the refusal title and the setting tip, with the site's inference wording described above. It shows no element-count line, no route control and no error notice, and **Recenter** is disabled.

A change of root starts a fresh read. The refusal carries no drawing and no route for that root.

## Waiting states and failures

While the first report of a tab load arrives, the pane shows a waiting state with no drawing. A node takes no input while it is leaving the drawing or while the drawing is being laid out.

A failed read shows one notice that names the failure, and the pane draws no graph from it. A failed route calculation shows its notice in the route panel. A failed action, such as a refused completion, shows a notice beside the graph. A node or a connection that the refreshed report does not hold fades out of the drawing.

## What a change redraws

A change that adds or removes nodes or connections, such as a category toggle or the inactive retention of a selected course, produces a structural key that the cache may not hold, and its report produces another arrangement that the drawing moves between. A change of root morphs the held drawing into the drawing the report describes.

A change that only alters box states, such as a completion, an exclusion, a node mark or the basis, leaves the held report in place and changes the box marks without a graph read. The drawing holds its layout while the node footprints are equal, and a phone layout runs when a state-driven mark changes a node's rendered height. The viewport transform is the same in both cases.

[Graph layout](/docs/frontend/graph-layout.md#layout-thread) states the signature that decides between the held layout and another one.

## Where to read more

[Graph layout](/docs/frontend/graph-layout.md) describes the graph model, the layout thread, the animated drawing and the route projection behind the pane. [Browser state](/docs/frontend/browser-state.md) describes the profile fields the pane reads and writes.
