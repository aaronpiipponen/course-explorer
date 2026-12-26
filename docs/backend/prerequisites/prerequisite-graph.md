# Prerequisite graph

The prerequisite graph presents one course's requirements as one solver structure and one derived drawing.

A graph read compiles the requirements of one [graph root](/docs/reference/glossary.md#prerequisites-and-routes), the top course of the drawing, into one solver structure and derives the drawing from it. The read returns the drawing, the structure and the [support bindings](/docs/reference/glossary.md#prerequisites-and-routes) that link each calculation support to its boxes. The browser calculates the route from the held structure and live profile inputs, ending in one [route outcome](/docs/reference/glossary.md#prerequisites-and-routes).

Finding the least expensive set of courses is a separate explicit calculation in [Minimum route](/docs/backend/prerequisites/minimum-route.md). The machine route command compiles the same kind of structure through the same command module and reads no web graph report or web-only metadata. The web response adds the serving dataset identity, the configured [allocation limit](/docs/reference/glossary.md#prerequisites-and-routes) and [assumed course credits](/docs/reference/glossary.md#courses-and-the-catalogue), so the browser needs no second read. A cached route passes directly to the result and panel without a worker. [Prerequisite compiler](/docs/backend/prerequisites/prerequisite-compiler.md) and [Prerequisite display projection](/docs/backend/prerequisites/display-projection.md) describe both.

## One structure and one drawing

One graph read compiles the root's requirements into one solver structure and projects the drawing from it alone. The drawing and route calculation therefore describe the same requirements. The read returns the structure, the drawing, the bindings and the [drawing allowance](/docs/reference/glossary.md#prerequisites-and-routes).

The diagram shows one graph read returning the structure, drawing and allowance, the refusal above the compile limit, and the route calculation that reads the held structure.

![One graph read returns the solver structure with its support bindings, the drawing and the drawing allowance, and refuses a graph that needs more pieces than the compile limit with no structure, drawing or route. The browser route calculation reads the held structure with the live profile inputs and returns a route outcome.](/docs/diagrams/prerequisite-graph-report.svg)

In the example dataset, DEMO.OBS.301 requires DEMO.LAB.201 and DEMO.SIGNAL.101 together. DEMO.LAB.201 accepts DEMO.SIGNAL.101 or DEMO.GRID.101, so the drawing shows DEMO.SIGNAL.101 as one shared box on both branches.

## Categories and toggles

Required prerequisites are drawn by default. The **Recommended** and **Inferred** toggles are off by default. Enabling **Recommended** adds recommended prerequisites to the drawing and route calculation. Enabling **Inferred** adds inferred prerequisites to both.

The toggles are independent, so an inferred recommended prerequisite takes part only when both are enabled. A disabled category contributes no requirement, course or read. The activity scope is a further input of the same read.

When `WEB_INFERENCE_ENABLED` is false in a site's `config/web.toml`, the web read forwards the inference toggle as off whatever a request asks for. The switch bounds that read alone. Official data and the saved profile toggle are untouched, and the machine command and compiler take the inference toggle from their caller.

## Official and inferred pools

Official data is what the university publishes. An inferred prerequisite comes from analysis of teaching text, is stored apart from official data, and is marked **inferred**.

For each enabled category, every official option and every inferred option of that category forms one flat OR. One complete option satisfies the category. Required and recommended pools are separate and join through one AND.

A non-root course node is marked **inferred** only when inferred provenance reaches it and no official provenance does. A node reached by both is drawn as official. The marker is presentation only, and the machine facts keep each relationship's provenance.

## Equivalence groups and substitutions

An equivalence group holds two or more courses that analysis of teaching text treats as interchangeable. A substitution is a set of courses the university accepts in place of one course, and it applies in that direction only.

When inference is enabled, an equivalence group containing a prerequisite course adds its other members as inferred alternatives. These stand beside that course and its substitution options. The course, its substitution options and its inferred equivalents form one flat OR, so any one meets the requirement.

Membership is not transitive: an offered equivalent brings its ordinary prerequisites and never its substitutes or further groups. The root and any ancestor are never offered, and an occurrence offered inferred equivalents that shares a group with the root or an ancestor is ignored where it occurs.

## Modules in the graph

A prerequisite module becomes one box with the module's official identity and the official member course cards it collects. Its own rule tree is not drawn and the box connects to no member. Its only children are prerequisites of its members that are not members themselves. A member reached from another tree draws as an ordinary course box with its chain, and a member's outside prerequisite is one box shared by the module and that occurrence.

For the root's academic year the graph uses the module version policy. It tags a module box from another year with that academic year, as [Representative versions and activity](/docs/backend/catalogue/representative-versions.md#modules-for-an-academic-year) states. The graph help states the order and the tag.

A module inside another module is structural content of the enclosing one. Its courses join the outer card list and no nested module box is drawn. A collected member's external prerequisite attaches to the outer box because its module must provide it. Cards are not course nodes, so a course reached as an ordinary prerequisite elsewhere draws its own canonical course box with its own prerequisites, even as a mandatory member.

A member's prerequisite follows these drawing rules:

- A prerequisite in the same module draws no line, because the module already holds the course, for a mandatory and an optional member alike.
- A prerequisite in another module draws a standalone course box, never a connection into that module's box.
- A prerequisite that is a whole module draws that module's box.
- Two modules sharing a member each draw their own connection to the member's external prerequisite, and the shared course is charged once. Those connections belong to the member and its expanded occurrences, so a basis-covered member does not light its unselected closure.
- A member's prerequisite choice draws its OR box, and an inferred-only connection is dashed.

An unexpandable module as a direct requirement becomes one box with no member cards and a located reason. No placeholder stands in for a module whose content disappeared.

An ignored part draws nothing anywhere. Freely chosen studies and an empty option appear only in the located reasons and are not expanded into courses.

A course member that draws no box contributes no origin marker. An independently inferred-only card of that course is therefore drawn inferred, while an independently visible official occurrence suppresses the marker. A member also reached independently draws its own canonical course box, where official and inferred facts aggregate without relabeling an official occurrence as inferred.

## Nodes, sharing and marks

One canonical course is one global box. A visible module box is its own box, and an expanded-course boundary is transparent. A numeric rule and a logical group with no drawn child draw no box, so the drawing holds only course, module, AND, OR and unresolved boxes.

The drawing holds at most one connection between any two boxes, standing for every relationship between them: official and inferred, required and recommended, or two routes through folded connectors. A connection is dashed only when every relationship it stands for is inferred, and any official relationship makes it solid. Required and recommended relationships draw with the same line style, and a member lights only when the chosen derivation selects one of its occurrences.

Equal drawn requirements share one box, and one canonical course is one box wherever it is reached. Provenance, mark state, child order and multiplicity never separate equal drawings. One box may stand for several source occurrences while the calculation preserves every ordered occurrence. [Shared drawing identity](/docs/backend/prerequisites/display-projection.md#shared-drawing-identity) describes how a display box is identified and bound to the calculation.

A saved node mark names one drawn box. Only a module box carries marks, and a saved key for a connector box is inert.

A mark never changes which boxes are drawn: it applies to the whole box and every calculation piece behind it. A box the drawing does not emit retains its saved key and takes the mark when the same box returns. A structurally nested module has no box, so a saved key for one is inert. Course selection, completion and exclusion are separate from node marks.

Sharing changes the drawing only: the calculation and answer are the same with or without it. The inferred card marker and the dashing of an all-inferred connection are the two displays that distinguish origin.

## Route lighting

A route lights the boxes and connections of one chosen drawn occurrence per alternative. Mandatory occurrences light together, so two modules sharing a member light both connections to it. An unchosen alternative is dim even when its calculation support occurs in the route's evidence. Calculation, credit total, public facts and drawing identities do not depend on the drawing scope, and the route operation reports its result when the drawing is refused.

The browser lights the whole uncompleted route: the root, every uncompleted course and the connector boxes between them. A completed box is dim, and so is every connection into or out of it. A box lights only on a selected path from the root.

Nothing lit therefore floats alone, a lit AND or OR box has a lit child, and a route that adds nothing lights the root alone. A credit obligation draws no box, so the route panel's unexpandable-content row states it. [Minimum route](/docs/backend/prerequisites/minimum-route.md#the-panel-and-the-graph) states how the panel shows the route.

In the example graph of DEMO.OBS.301 with no completed courses, the route lights DEMO.OBS.301, DEMO.LAB.201 and DEMO.SIGNAL.101, and dims DEMO.GRID.101.

## Box states and the drawing inputs

The graph report carries the requirement structure and drawing. The browser evaluates each drawn box's state from the report and live profile and writes nothing into the report. A course box reads the profile's completed set, excluded courses and chosen basis. A module box is automatically fulfilled only when the basis already meets its requirements, and its mark applies to the whole box.

A graph whose box evaluation counted a course at the configured assumed credit value shows one **Assumed credits used** caption beside its result. A graph that only receives an unknown-credit input course does not. A shown route uses the route panel caption instead.

A graph request carries the root, the selected and completed sets, the **Recommended** and **Inferred** toggles and the activity scope. It carries no marks, basis or excluded courses, and the two course sets serve only the retention of inactive courses under **Active only**. The browser reads the basis, excluded courses and node marks from the profile and combines them with the held structure. Because the drawing does not depend on box state, changing a mark redraws the same boxes in the same places.

## Basis, completed courses, exclusions and activity

The calculation basis is the set of courses that already counts as covered: the completed courses or every selected course. The app shows it as **Route basis**. A course in the basis satisfies its requirement at no cost, and its prerequisites are not expanded below it. A completed course is always selected, so it is in either basis.

A course marked **Excluded** is drawn with a mark and its own prerequisites. Exclusion is a calculation rule. An excluded course never counts as covered, and no route passes through it, while its descendants are usable through another route. Excluding the root blocks the whole route calculation, while the drawing draws the root and its requirements. Exclusions and node marks live in the browser and never enter a graph request.

Under **Active only**, an inactive course not in the request's selected courses is left out of the compiled structure and appears in neither the drawing nor the route. Under the all-courses scope an inactive course is allowed and exposes its retained official, substitution and inferred requirements as an active course does. The root compiles its retained structure in either scope, and a retained inactive basis course is in the structure and satisfies its dependants.

An inferred set and an equivalence group a course holds are readable when the course turns inactive. The graph applies its ordinary activity scope to them, so an inactive target in the all-courses scope shows its retained prerequisites.

## Unresolved requirements and ignored parts

An unresolved requirement is an official requirement that cannot be resolved to courses, such as a reference to a missing course, an ambiguous module version, a malformed module rule or a course cycle. It draws as a located box with its reason.

A course cycle back to a course above is one unresolved requirement. The drawing shows it as one located box whose reason reads **Course reference cycle** in place of the ancestor's course box. No drawn requirement loops back to a course above it, and every connector has a drawn parent.

An ignored part is official source structure the calculation leaves out, such as freely chosen studies or an empty option. No ignored part draws a box or annotation, and the graph help lists each one with its kind and the module or course it belongs to. A module version fallback is not an ignored part. A substitution option naming a missing course is a structure diagnostic that draws nothing and is named in the graph help.

Both kinds of reason belong to the graph report, so they are readable without a route calculation. A minimum route is a separate explicit calculation in the browser.

## The drawing limit

`PREREQUISITE_GRAPH_MAX_ELEMENTS` in `config/web.toml` sets the largest number of drawing elements, counted as every node plus every edge. The example sets 500.

The read reports its counts in the [drawing allowance](/docs/reference/glossary.md#prerequisites-and-routes), which carries the configured limit, the course, node, edge and element counts and whether the browser may draw them.

A graph above the limit is reported without a drawing, with the solver structure, the counts and the located reasons. The refusal affects the drawing only: the calculation and the separate route calculation give the same result either way.

[Graph report payload and projection](/docs/experiments/graph-and-route-algorithms/graph-report-payload-and-projection.md#drawing-allowance) gives the drawings allowed and refused at the 500-element limit.

## The compile limit

`PREREQUISITE_GRAPH_MAX_COMPILED_PIECES` in `config/web.toml` sets the largest number of calculation pieces one graph read may compile. The example sets 150000.

A graph whose compile needs more pieces than that limit is refused before projection, with status 422 and the typed body `{"detail": "Prerequisite graph too large", "reason": "graph_too_large"}`. The refusal produces no solver structure, no drawing and no route for that root.

The machine route command and the script adapter apply neither the compile limit nor the drawing limit, and the route command compiles its own structure without either limit.

The refusal is measured in the admission graph cost cache under the refused root's canonical identity or exact official code. [Front router](/docs/backend/interfaces/front-router.md#admission-decisions) describes the measurement gate.
