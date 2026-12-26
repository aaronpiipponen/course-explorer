/** Route summary from the native graph/route data and renderer-specific route lighting. */
import type { DisplayLanguage } from "../../../state/types";
import type {
  GraphDisplayNode,
  PrerequisiteGraphReport,
  PrerequisitePath,
  PrerequisitePathState,
} from "../../../api/types";
import type { GraphModel, ModelNode } from "../graph/model";
import { connectorLabel } from "../graph/model";
import { localizedName } from "../../../shared/course/presentation";
import { effectiveCourseCredits } from "../../../solver/credits";
import { diagnosticText, reasonText, uiText } from "../../../shared/wording";

type RouteRow =
  | { kind: "course"; course: NonNullable<ModelNode["course"]> }
  | { kind: "opaque"; key: string; credits: string };
/** One route rendered as its state, credits, rows, problems and shortfalls. */
export type RouteSummary = {
  state: PrerequisitePathState;
  newCredits: string | null;
  fullCredits: string | null;
  rows: RouteRow[];
  missingCourseIds: string[];
  problems: {
    identity: string;
    nodeId: string;
    title: string | null;
    /** A reason that adds information, or null when it only restates the outcome. */
    reason: string | null;
  }[];
  shortfalls: { title: string; text: string }[];
  usesAssumedCredits: boolean;
};
type RouteView = RouteSummary & {
  lit: { nodes: Set<string>; edges: Set<string>; levels: Map<string, number> };
};
const format = (value: number, language: DisplayLanguage): string =>
  uiText(language, "{value} cr", { value: Number(value.toFixed(2)) });
const routeStates = new Set<PrerequisitePathState>([
  "exact",
  "approximate",
  "shortfall",
]);

function courseLabel(
  graph: PrerequisiteGraphReport,
  id: string,
  language: DisplayLanguage,
): string | null {
  const course = graph.solver.courses.find((item) => item.group_id === id);
  if (!course) return null;
  return uiText(language, "{code} {name}", {
    code: course.code,
    name: localizedName(language, course.name_fi, course.name_en, ""),
  }).trim();
}
function displayNode(
  graph: PrerequisiteGraphReport,
  nodeId: string,
): GraphDisplayNode | null {
  return graph.display?.nodes.find((node) => node.node_id === nodeId) ?? null;
}
function pieceLabel(
  graph: PrerequisiteGraphReport,
  pieceId: string,
  language: DisplayLanguage,
): string | null {
  const piece = graph.solver.pieces.find((item) => item.piece_id === pieceId);
  if (!piece) return null;
  if (piece.kind === "module_block" && piece.module_group_id !== null) {
    const module = graph.solver.modules.find(
      (item) => item.group_id === piece.module_group_id,
    );
    if (module)
      return localizedName(
        language,
        module.name_fi,
        module.name_en,
        module.code ?? uiText(language, "module"),
      );
  }
  const value = (min: string | number | null, max: string | number | null) => {
    if (min === null) return "";
    const a = Number(min);
    const b = max === null ? a : Number(max);
    return a === b ? `${a}` : `${a}–${b}`;
  };
  switch (piece.kind) {
    case "and":
      return uiText(language, "AND");
    case "or":
    case "expanded_course":
    case "course_alternatives":
      return uiText(language, "OR");
    case "cardinality":
      return uiText(language, "pick {range}", {
        range: value(piece.require_min, piece.require_max),
      });
    case "credits":
      return uiText(language, "{value} cr", {
        value: value(piece.credits_min, piece.credits_max),
      });
    case "course_count": {
      const count = value(piece.count_min, piece.count_max);
      return count === "1"
        ? uiText(language, "1 course")
        : uiText(language, "{value} courses", { value: count });
    }
    case "opaque_credits":
      return uiText(language, "{value} cr other", {
        value: value(piece.credits_min, piece.credits_max),
      });
    case "unresolved":
      return reasonText(piece.reason ?? "unresolved", language);
    default:
      return null;
  }
}
function nodeTitle(
  graph: PrerequisiteGraphReport,
  nodeId: string,
  language: DisplayLanguage,
  supportId: string | null = null,
): string | null {
  if (nodeId.startsWith("course:"))
    return courseLabel(graph, nodeId.slice("course:".length), language);
  const node = displayNode(graph, nodeId);
  if (node !== null) {
    if (node.kind === "module" && node.module_group_id !== null) {
      const module = graph.solver.modules.find(
        (item) => item.group_id === node.module_group_id,
      );
      if (module)
        return localizedName(
          language,
          module.name_fi,
          module.name_en,
          module.code ?? uiText(language, "module"),
        );
    }
    return connectorLabel(node, language);
  }
  const binding =
    (supportId === null
      ? undefined
      : graph.solver.bindings.find((item) => item.support_id === supportId)) ??
    graph.solver.bindings.find((item) => item.node_ids.includes(nodeId));
  return binding ? pieceLabel(graph, binding.piece_id, language) : null;
}
/** Return the display summary of one route result. */
export function buildRouteSummary(
  graph: PrerequisiteGraphReport,
  path: PrerequisitePath,
  language: DisplayLanguage,
): RouteSummary {
  const newIds = new Set(path.new_courses.map(({ course }) => course.group_id));
  const rows: RouteRow[] = [];
  if (routeStates.has(path.state)) {
    for (const entry of path.new_courses)
      rows.push({ kind: "course", course: entry.course });
    for (const item of path.new_opaque_work)
      rows.push({
        kind: "opaque",
        key: item.work_key,
        credits: format(Number(item.credits_min), language),
      });
  }
  const coveredCredits = path.covered_courses
    .filter((course) => !newIds.has(course.group_id))
    .reduce(
      (sum, course) =>
        sum +
        Number(effectiveCourseCredits(course, graph.assumed_course_credits)) /
          100,
      0,
    );
  const total =
    path.total_new_credits === null ? null : Number(path.total_new_credits);
  const seen = new Set<string>();
  const problems = path.problems.flatMap((problem) => {
    const identity = [
      problem.node_id,
      problem.reason,
      problem.detail ?? "",
    ].join("|");
    if (seen.has(identity)) return [];
    seen.add(identity);
    return [
      {
        identity,
        nodeId: problem.node_id,
        title: nodeTitle(graph, problem.node_id, language, problem.support_id),
        // The blocked heading and the size reason already say these, so they add nothing.
        reason:
          problem.reason === "excluded_node" ||
          problem.reason === "search_too_large"
            ? null
            : diagnosticText(problem.reason, problem.detail, language),
      },
    ];
  });
  const shortfalls = path.shortfalls.map((item) => {
    const label =
      nodeTitle(graph, item.node_id, language, item.support_id) ?? item.node_id;
    const count =
      item.kind === "all_mandatory" ||
      item.kind === "cardinality" ||
      item.kind === "course_count";
    return {
      title: label,
      text: count
        ? uiText(language, "Courses: {achieved} of {required}", {
            achieved: item.achieved_count ?? 0,
            required: item.required_count ?? 0,
          })
        : uiText(language, "{achieved} of {required} cr", {
            achieved: Number(item.achieved_credits),
            required: Number(item.required_credits),
          }),
    };
  });
  return {
    state: path.state,
    newCredits: total === null ? null : format(total, language),
    fullCredits:
      total === null ? null : format(total + coveredCredits, language),
    rows,
    missingCourseIds: path.new_courses.map(({ course }) => course.group_id),
    problems,
    shortfalls,
    usesAssumedCredits: path.uses_assumed_credits,
  };
}

/**
 * Return whether a drawn box counts as completed. A course is completed when the chosen basis
 * covers it. A module is completed when the chosen basis already fulfills its own rules or when it
 * carries the saved Complete mark. Both read the box state the graph already evaluates.
 */
function completedBox(node: ModelNode): boolean {
  const state = node.state;
  if (state === null) return false;
  if (node.kind === "course") return state.satisfied_by_basis;
  return state.manually_completed || state.satisfied_by_basis;
}

/** Return the drawn route lighting of one route result. */
export function buildRouteView(
  path: PrerequisitePath,
  model: GraphModel,
  summary: RouteSummary,
): RouteView {
  const litNodes = new Set<string>();
  const litEdges = new Set<string>();
  // An opened course the chosen basis already covers has no work to light.
  const root = model.nodes.find((node) => node.id === model.rootId);
  const rootCompleted = root !== undefined && completedBox(root);
  // An opened course the chosen basis covers leaves the drawing dim. Every other outcome keeps the
  // root lit.
  if (!rootCompleted) litNodes.add(model.rootId);
  if (routeStates.has(path.state) && !rootCompleted) {
    // A completed box stops the lighting, so no connection into or out of one is lit. The box state
    // the graph already evaluates decides it for courses and modules. The route's own witnesses
    // cover a course even when the drawing carries no state for it.
    const covered = new Set(
      path.covered_courses.map((course) => course.group_id),
    );
    const barriers = new Set(
      model.nodes
        .filter(
          (node) =>
            completedBox(node) ||
            (node.kind === "course" &&
              node.course !== undefined &&
              covered.has(node.course.group_id)),
        )
        .map((node) => node.id),
    );
    const members = new Set(path.lit_members);
    const fresh = new Set(
      path.new_courses.map(({ course }) => course.group_id),
    );
    const candidates = model.edges.filter(
      (edge) =>
        edge.memberIds.some((memberId) => members.has(memberId)) &&
        !barriers.has(edge.source) &&
        !barriers.has(edge.target),
    );
    // Every drawn box the selected connections reach from the root. A module box that holds a
    // still-to-be-completed member is a terminal only when a selected connection reaches it, so
    // the boxes of the unchosen occurrences stay dim.
    const reachable = new Set<string>();
    const frontier = [model.rootId];
    while (frontier.length) {
      const current = frontier.shift()!;
      for (const edge of candidates) {
        if (edge.source !== current) continue;
        if (reachable.has(edge.target)) continue;
        reachable.add(edge.target);
        frontier.push(edge.target);
      }
    }
    // The lit terminals are the boxes the selected connections reach from the root: every course
    // still to be completed and the module box that carries one. A box the selected connections
    // cannot reach stays dim, so nothing lit floats alone.
    const terminals = new Set<string>();
    for (const node of model.nodes) {
      if (
        node.kind === "course" &&
        node.course !== undefined &&
        fresh.has(node.course.group_id) &&
        reachable.has(node.id)
      )
        terminals.add(node.id);
      if (
        node.kind === "module" &&
        reachable.has(node.id) &&
        (node.members ?? []).some((course) => fresh.has(course.group_id))
      )
        terminals.add(node.id);
    }
    terminals.delete(model.rootId);
    // A connector box and a connection are lit only on a selected path from the root to a lit
    // terminal, so no lit connector is left without a lit child.
    const forward = reachable;
    const backward = new Set<string>();
    const queue = [...terminals];
    while (queue.length) {
      const current = queue.shift()!;
      for (const edge of candidates) {
        if (edge.target !== current) continue;
        if (backward.has(edge.source)) continue;
        backward.add(edge.source);
        queue.push(edge.source);
      }
    }
    for (const nodeId of forward)
      if (backward.has(nodeId)) litNodes.add(nodeId);
    for (const nodeId of terminals) litNodes.add(nodeId);
    for (const edge of candidates)
      if (litNodes.has(edge.source) && litNodes.has(edge.target))
        litEdges.add(edge.id);
  } else if (
    (path.state === "no_solution" || path.state === "unresolved") &&
    !rootCompleted
  ) {
    // These outcomes carry no route work. They name the boxes that block or cannot be resolved, and
    // each named box lights with the drawn connections that join it to the root, under the same
    // rules: a completed box is never lit, and nothing lit floats alone.
    const completed = new Set(
      model.nodes.filter((node) => completedBox(node)).map((node) => node.id),
    );
    const edges = model.edges.filter(
      (edge) => !completed.has(edge.source) && !completed.has(edge.target),
    );
    const targets = new Set(
      [
        ...path.problems.map((problem) => problem.node_id),
        ...path.blocked_excluded_node_keys,
      ].filter((nodeId) => !completed.has(nodeId)),
    );
    const forward = new Set<string>([model.rootId]);
    const frontier = [model.rootId];
    while (frontier.length) {
      const current = frontier.shift()!;
      for (const edge of edges) {
        if (edge.source !== current || forward.has(edge.target)) continue;
        forward.add(edge.target);
        frontier.push(edge.target);
      }
    }
    const backward = new Set<string>();
    const queue = [...targets];
    while (queue.length) {
      const current = queue.shift()!;
      for (const edge of edges) {
        if (edge.target !== current || backward.has(edge.source)) continue;
        backward.add(edge.source);
        queue.push(edge.source);
      }
    }
    for (const nodeId of forward)
      if (backward.has(nodeId)) litNodes.add(nodeId);
    // A named box lights only when the surviving connections join it to the root, so a box behind
    // a completed one stays dim and nothing lit floats alone.
    for (const nodeId of targets) if (forward.has(nodeId)) litNodes.add(nodeId);
    for (const edge of edges)
      if (litNodes.has(edge.source) && litNodes.has(edge.target))
        litEdges.add(edge.id);
  }
  const levels = new Map<string, number>([[model.rootId, 0]]);
  const children = new Map<string, string[]>();
  for (const edge of model.edges) {
    const targets = children.get(edge.source) ?? [];
    targets.push(edge.target);
    children.set(edge.source, targets);
  }
  const queue = [model.rootId];
  while (queue.length) {
    const current = queue.shift()!;
    for (const target of children.get(current) ?? [])
      if (!levels.has(target)) {
        levels.set(target, levels.get(current)! + 1);
        queue.push(target);
      }
  }
  return {
    ...summary,
    lit: { nodes: litNodes, edges: litEdges, levels },
  };
}
