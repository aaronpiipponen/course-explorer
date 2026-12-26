# Prerequisite display projection

The native projector turns one compiled solver structure into the display pieces, their identities, their support bindings and the projection contexts a route calculation lights.

## The projection

`native/projector.cpp` owns the one projection. `PrerequisiteGraphCompiler.compile` asks the native compiler for the structure and its drawing in one call. `src/course_explorer/prerequisite/projection.py` keeps only the frozen drawing DTOs and the request-local element allowance.

The native projector builds one normalized display recipe per `(owner, use, member set, module-body flag, structural module flag, parent operator, path flags)` context. It then collects the reachable `(recipe, parent display piece, nearest display piece)` context DAG and emits display pieces, connections, bindings, diagnostics and projection contexts into the same record view.

Elided recipes are flattened during that walk, and the walk emits only reachable attachments. Every recipe caches its set of drawn targets: a visible recipe holds its own fingerprint, and a hidden recipe holds the union of its children's cached sets. Elision and module or connector identity read that one set, so unique displayed targets decide elision while the recipe holds every direct child reference and source binding.

A hidden-member marker is a string in a recipe's set of drawn targets. A connector that keeps its box and has a child branch holding only hidden module members adds one marker. The marker is built from the digest of those member IDs. Markers count as unique targets and enter the box identity.

Markers travel up through a transparent recipe that draws a child target, and they are never boxes or connections. An elided connector with no drawn child target keeps its markers out of its attachment, so an outer connector over it receives none.

The native projector gives each occurrence a key of its recipe's stable context key, its parent display piece and its nearest display piece. The occurrence's identity is `c:` plus a content digest of that flat tuple. Each `PrerequisiteProjectionContext` stores the native owner and piece, the native child slots as `(slot, context_id)` pairs and the member IDs that occurrence selects.

A repeated flat key resolves to one row, so both native paths to a shared occurrence reference the same child context without enumerating reaching paths. The outermost emission returns the root context ID.

The projector emits each occurrence according to its role.

- A visible occurrence emits its display piece and its incoming endpoint and fact attachment. It binds its supports to its own display piece and associates that attachment with its own context.
- A transparent occurrence emits no edge. It binds to `binding_key` when it has one, and otherwise to the inherited nearest display piece. Its children keep the inherited parent and nearest display pieces.
- An expanded occurrence places its descendants at `descendant_anchor`, so a visible head anchors its closure while a hidden head inherits the containing display piece.

The materializer reads the emitted display-piece and edge tables without reordering or deriving them.

`PrerequisiteDisplayNode` carries a content-addressed identity, its display kind, owner, course or module identity, reason or detail, member and diagnostic IDs, the path flags, provenance flags, the inferred-card marker, `fallback_year` and `markable`. For unresolved display pieces `reason` is the unresolved reason. `fallback_year` is the academic year start of the module version a fallback selected and is unset for every other box. `markable` is true exactly for module display pieces.

`PrerequisiteDisplayEdge` groups every relationship between one endpoint pair, lists its member IDs and is `inferred_only` when every member fact is inferred. `PrerequisiteDrawingGraph` holds the sorted display pieces and edges. `PrerequisiteDrawingAllowance` carries the configured limit and the unique reachable counts.

The projector preserves canonical course display pieces, same-operator folding and one module box per module. It follows these drawing rules.

- Groups nested under the same operator fold together before an attachment is emitted.
- A visible module box is its own display piece.
- An expanded-course boundary is transparent.
- A numeric rule and a connector with source children but no drawn child target are transparent.
- A logical group with at most one drawn target collapses to it.
- A childless unresolved requirement is a box.

The drawing holds only course, module, AND, OR and unresolved boxes.

A visible course occurrence that closes a cycle becomes one unresolved display piece. Its `reason` is `course_cycle`, and its `referenced_group_id` is the course's canonical group. It holds no drawn child and emits no course display piece.

The connection from its parent therefore ends on the reason box. No drawn requirement loops back to a course above it, and every drawn connection has a parent. The calculation leaf, its diagnostic and the route problem carry the canonical course identity. A cycle-closing occurrence that is a hidden module member emits nothing, like every hidden member.

## Module boxes and nested modules

One module display piece holds the flattened course cards of the module rules it contains. The module's own rule tree is not drawn: every connector inside that tree is transparent, except a substitution or equivalent-course group, which keeps its OR box. The module's children are the drawn prerequisites of its members, and it is never connected to a member.

A member's prerequisite box is built under the member's own owner. It therefore has one identity and is a child of the module and of every outside occurrence of that member.

A structurally nested module contributes its cards and external obligations to the enclosing display piece and emits no display piece of its own. The member list already reaches through such a nested module and stops at an expanded course head. A whole-module prerequisite met inside a member's own closure draws that module's display piece, because an expanded-course boundary resets the structural context.

## Hidden heads and origin flags

A hidden module-member head contributes no global course display piece. Its source use and fact bind to its containing display piece, while its real external obligations attach to the containing module as a conditional subtree. The subtree attachments belong to the member and expanded child contexts, so a basis-covered member never lights its unselected closure. Only a visible course occurrence contributes its origin flags, so a hidden official member never suppresses an independently visible inferred-only card.

An ignored part draws no display piece, so every emitted display piece is root-reachable.

## Marks and the allowance

A saved mark never changes a recipe identity or a fold decision. A saved key for a connector box has no effect, because only module boxes are markable. The allowance counts the unique reachable display-piece IDs and endpoint records before any display DTO is materialized, so a refused or route-only projection receives its bindings, projection contexts and members, and a refused report carries no serialized display graph. The configured `WebSettings.prerequisite_graph_max_elements` limit never applies to solving.

## Shared drawing identity

A display identity is `(course owner, content fingerprint)`: the displayed kind, its displayed values and the sorted unique fingerprints of its drawn children. A logical group whose children reach exactly one unique drawn target collapses to that target even when it lists several source occurrences. Each occurrence holds its own recipe reference, binding and native context row. One canonical course is one global box, and no box carries two identical drawn subtrees, whatever the origin or required or recommended category of the relationships behind them.

Courses are global terminals. Provenance, official kind, inferred category, inference metadata, mark state, child order, multiplicity, work keys and localized names never separate equal drawings. A mark is fixed input: a saved key for a display piece that a normalized drawing does not emit has no effect and applies again if the same identity returns. A structurally nested module emits no display piece, so a saved key for one has no effect.

The compact bindings map every scoped calculation support to the display pieces and markable boxes it represents. The browser never converts a calculation identity into a display identity. A hidden head, an elided wrapper, a structural nested module and a module-body support bind to their nearest emitted containing display piece, so no binding points to an un-emitted display piece.

A mark on a module display piece therefore applies to every calculation piece behind it, including opposite child orders and repeated numeric slots, while the calculation keeps each slot. A support may bind several display pieces when a shared course is reached from several owners.

A connection groups its members by endpoint pair and complete fact, so the drawing holds at most one connection between any two boxes. Its identity is `m:` plus a digest of the endpoint pair and the fact. Alternative occurrences of one endpoint pair and fact therefore share one member.

One member is attributed to the union of its attachments' context IDs. Each selecting context stores the member IDs its occurrences own, and a purely synthetic diagnostic attachment has no context and never lights. Required and recommended relationships draw with the same line style, and a connection is `inferred_only` only when every member fact is inferred.

The drawing carries no computed node or member state. The browser computes lighting with `projectRoute` in `web/src/solver/route-projection.ts`. It pairs each projected context with its selected drawing node, collects the members that context owns and follows only the child slots the node carries. It then derives the route's selected drawing identities from the root plus the source and target endpoints of those lit members. The browser lights the whole uncompleted route among them.

A support that binds several drawn locations therefore contributes only the locations a chosen occurrence meets. [Satisfaction evaluation](/docs/backend/prerequisites/satisfaction-evaluation.md#the-browsers-box-states) states the box states the browser computes from this projection.

## Tests

`tests/prerequisite/test_graph_projection.py` covers:

- canonical course display pieces shared globally
- identical logical subtrees shared across provenance
- visible connections grouped with their relationship evidence
- module cards that hide a member closure without relabeling an independent occurrence
- one module node whose children are its members' outside prerequisites
- the elision of a connector with no drawn child
- single-child collapsing
- the composed AND role
- provenance flags
- activity retention
- external module dependencies
- a member whole-module prerequisite
- module-membership scoping of shared external connections
- a member prerequisite choice that keeps its conditional OR
- a member prerequisite choice whose elided OR leaves an outside course as its drawn child

`tests/prerequisite/conftest.py` supplies the native fixture library these tests compile through.

`tests/prerequisite/test_graph_failures.py::test_compiler_drops_direct_self_occurrences_but_preserves_indirect_cycles` covers the located cycle box: one unresolved display piece, the exact connection pair, no connection back to the ancestor, and an incoming connection on every other piece.
