/** Route projection guarantees from native display identities and route-only results. */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type {
  GraphDisplayNode,
  PrerequisiteGraphReport,
  PrerequisitePath,
} from "../../../api/types";
import { buildGraphModel } from "../graph/model";
import { buildRouteSummary, buildRouteView } from "./route";
import { uiText } from "../../../shared/wording";
import { ReadCacheContext } from "../../../app/readCacheContext";
import { READ_CACHE_CAPACITY, ReadCache } from "../../../app/readCache";
import { StoreContext } from "../../../state/context";
import { createBrowserStore } from "../../../state/store";
import { WebFeaturesContext } from "../../../app/webFeaturesContext";
import { NoticeProvider } from "../../../shared/NoticeProvider";
import { RoutePanel } from "./RoutePanel";
import type { MinimumRouteSession } from "./useMinimumRoute";

const course = (group_id: string, credits_min: string | null) => ({
  group_id,
  name_fi: null,
  name_en: group_id,
  code: group_id,
  credits_min,
  credits_max: null,
  is_active: true,
  official_url: "https://example.invalid",
});
const orNode = "s:root:d:aaaaaaaaaaaaaaaaaaaaaaaa";
const displayNode = (node: Partial<GraphDisplayNode>): GraphDisplayNode => ({
  node_id: "",
  kind: "or",
  owner_group_id: "root",
  course_group_id: null,
  module_group_id: null,
  fallback_year: null,
  referenced_group_id: null,
  reason: null,
  detail: null,
  member_group_ids: [],
  diagnostic_ids: [],
  is_root: false,
  via_inferred: false,
  via_recommended: false,
  has_official_provenance: true,
  has_inferred_provenance: false,
  display_as_inferred: false,
  markable: false,
  ...node,
});
const courseNode = (group_id: string, is_root = false): GraphDisplayNode =>
  displayNode({
    node_id: `course:${group_id}`,
    kind: "course",
    course_group_id: group_id,
    is_root,
    owner_group_id: null,
  });
const graphReport = (
  members: readonly string[] = ["m:first"],
  displayAllowed = true,
): PrerequisiteGraphReport =>
  ({
    drawing: {
      allowed: displayAllowed,
      limit: 200,
      course_count: 4,
      node_count: 5,
      edge_count: 4,
      element_count: 9,
    },
    dataset_identity: "synthetic-dataset",
    assumed_course_credits: "5",
    max_compact_nodes: 10000,
    solver: {
      root_group_id: "root",
      academic_year_start: 2026,
      root_use_id: null,
      pieces: [],
      uses: [],
      facts: [],
      diagnostics: [],
      root_diagnostic_ids: [],
      courses: [
        course("root", "5"),
        course("new", "3"),
        course("covered", "4"),
        course("unused", "8"),
      ],
      modules: [],
      include_recommended: false,
      include_inferred: false,
      active_only: false,
      inferred_coverage: [],
      excluded_group_ids: [],
      completed_node_keys: [],
      excluded_node_keys: [],
      bindings: [],
      projection_root_context_id: null,
      projection_contexts: [],
      members: [],
    },
    display: displayAllowed
      ? {
          nodes: [
            courseNode("root", true),
            courseNode("new"),
            courseNode("covered"),
            courseNode("unused"),
            displayNode({ node_id: orNode }),
          ],
          edges: [
            {
              edge_id: "e:root-or",
              source_node_id: "course:root",
              target_node_id: orNode,
              member_ids: ["m:root"],
              inferred_only: false,
            },
            {
              edge_id: "e:or-new",
              source_node_id: orNode,
              target_node_id: "course:new",
              member_ids: members,
              inferred_only: false,
            },
            {
              edge_id: "e:or-covered",
              source_node_id: orNode,
              target_node_id: "course:covered",
              member_ids: ["m:covered"],
              inferred_only: false,
            },
            {
              edge_id: "e:or-unused",
              source_node_id: orNode,
              target_node_id: "course:unused",
              member_ids: ["m:unused"],
              inferred_only: false,
            },
          ],
        }
      : null,
  }) as unknown as PrerequisiteGraphReport;
const path = (
  state: string,
  overrides: Record<string, unknown> = {},
): PrerequisitePath =>
  ({
    state,
    new_courses: [],
    total_new_credits: null,
    new_opaque_work: [],
    selected_nodes: [],
    lit_members: [],
    covered_courses: [],
    facts: [],
    shortfalls: [],
    blocked_excluded_group_ids: [],
    blocked_excluded_node_keys: [],
    problems: [],
    ...overrides,
  }) as unknown as PrerequisitePath;

describe("minimum-route projection", () => {
  it("lights returned members and sums new plus covered credits without a drawing", () => {
    for (const language of ["en", "fi"] as const) {
      const graph = {
        ...graphReport(),
        assumed_course_credits: "10",
      };
      const route = path("exact", {
        new_courses: [{ course: course("new", "3"), node_ids: ["course:new"] }],
        total_new_credits: "3",
        selected_nodes: ["course:root", orNode, "course:new", "course:covered"],
        lit_members: ["m:root", "m:first", "m:covered"],
        covered_courses: [course("covered", null)],
        uses_assumed_credits: true,
      });
      const model = buildGraphModel(graph, language, []);
      const summary = buildRouteSummary(graph, route, language);
      const view = buildRouteView(route, model, summary);
      expect([...view.lit.edges]).toEqual(["e:root-or", "e:or-new"]);
      expect(view.lit.nodes).toEqual(
        new Set(["course:root", orNode, "course:new"]),
      );
      expect(view.lit.edges.has("e:or-covered")).toBe(false);
      expect(view.lit.edges.has("e:or-unused")).toBe(false);
      expect(view.lit.levels.get("course:new")).toBe(2);
      expect(view.newCredits).toBe(
        uiText(language, "{value} cr", { value: 3 }),
      );
      expect(view.fullCredits).toBe(
        uiText(language, "{value} cr", { value: 13 }),
      );
      expect(view.usesAssumedCredits).toBe(true);
      expect(
        view.rows.map((row) => row.kind === "course" && row.course.group_id),
      ).toEqual(["new"]);
      // A refused drawing still produces the identical totals, rows and titles.
      const refused = {
        ...graphReport(["m:first"], false),
        assumed_course_credits: "10",
      };
      const refusedSummary = buildRouteSummary(refused, route, language);
      expect(refusedSummary.newCredits).toBe(summary.newCredits);
      expect(refusedSummary.fullCredits).toBe(summary.fullCredits);
      expect(refusedSummary.rows).toEqual(summary.rows);
      expect(refused.display).toBeNull();
    }
  });

  it("lights one connection when any returned member is lit", () => {
    const graph = graphReport(["m:first", "m:second"]);
    const model = buildGraphModel(graph, "en", []);
    const build = (members: string[]) => {
      const route = path("exact", {
        new_courses: [{ course: course("new", "3"), node_ids: ["course:new"] }],
        total_new_credits: "3",
        selected_nodes: ["course:root", orNode, "course:new"],
        lit_members: members,
      });
      return buildRouteView(
        route,
        model,
        buildRouteSummary(graph, route, "en"),
      );
    };
    expect(model.edges.filter((edge) => edge.id === "e:or-new")).toHaveLength(
      1,
    );
    expect(build(["m:root", "m:first"]).lit.edges.has("e:or-new")).toBe(true);
    expect(build(["m:root", "m:second"]).lit.edges.has("e:or-new")).toBe(true);
    expect(build(["m:root"]).lit.edges.has("e:or-new")).toBe(false);
  });

  it("lights every terminal on a selected path and never a completed box", () => {
    const firstOr = "s:root:d:aaaaaaaaaaaaaaaaaaaaaaaa";
    const secondOr = "s:root:d:bbbbbbbbbbbbbbbbbbbbbbbb";
    const edge = (
      id: string,
      source: string,
      target: string,
      members: string[],
    ) => ({
      edge_id: id,
      source_node_id: source,
      target_node_id: target,
      member_ids: members,
      inferred_only: false,
    });
    const graph: PrerequisiteGraphReport = {
      drawing: {
        allowed: true,
        limit: 200,
        course_count: 4,
        node_count: 7,
        edge_count: 6,
        element_count: 13,
      },
      dataset_identity: "synthetic-dataset",
      assumed_course_credits: "5",
      max_compact_nodes: 10000,
      solver: {
        root_group_id: "root",
        academic_year_start: 2026,
        root_use_id: null,
        pieces: [],
        uses: [],
        facts: [],
        diagnostics: [],
        root_diagnostic_ids: [],
        courses: [
          course("root", "5"),
          course("fresh", "3"),
          course("spent", "4"),
          course("idle", "8"),
        ],
        modules: [],
        include_recommended: false,
        include_inferred: false,
        active_only: false,
        inferred_coverage: [],
        excluded_group_ids: [],
        completed_node_keys: [],
        excluded_node_keys: [],
        bindings: [],
        projection_root_context_id: null,
        projection_contexts: [],
        members: [],
      },
      display: {
        nodes: [
          courseNode("root", true),
          displayNode({ node_id: firstOr }),
          displayNode({ node_id: secondOr }),
          courseNode("fresh"),
          courseNode("spent"),
          courseNode("idle"),
        ],
        edges: [
          edge("e:root-a", "course:root", firstOr, ["m:root"]),
          edge("e:a-spent", firstOr, "course:spent", ["m:spent"]),
          edge("e:a-fresh", firstOr, "course:fresh", ["m:fresh"]),
          edge("e:root-b", "course:root", secondOr, ["m:b"]),
          edge("e:b-idle", secondOr, "course:idle", ["m:idle"]),
        ],
      },
    } as unknown as PrerequisiteGraphReport;
    const model = buildGraphModel(graph, "en", []);
    const build = (route: PrerequisitePath) =>
      buildRouteView(route, model, buildRouteSummary(graph, route, "en"));
    const view = build(
      path("exact", {
        new_courses: [
          { course: course("fresh", "3"), node_ids: ["course:fresh"] },
        ],
        total_new_credits: "3",
        covered_courses: [course("spent", "4")],
        lit_members: ["m:root", "m:spent", "m:fresh", "m:b", "m:idle"],
      }),
    );
    expect(view.lit.nodes).toEqual(
      new Set(["course:root", firstOr, "course:fresh"]),
    );
    expect([...view.lit.edges].sort()).toEqual(["e:a-fresh", "e:root-a"]);
    expect(
      view.rows.map((row) => row.kind === "course" && row.course.group_id),
    ).toEqual(["fresh"]);
    expect(view.fullCredits).toBe(uiText("en", "{value} cr", { value: 7 }));
    // A chosen path with no new course lights the root alone.
    const idle = build(
      path("exact", {
        lit_members: ["m:root", "m:b"],
      }),
    );
    expect(idle.lit.nodes).toEqual(new Set(["course:root"]));
    expect([...idle.lit.edges]).toEqual([]);
    // A credit obligation draws no box, so it lights nothing. The panel row states it.
    const obligation = build(
      path("exact", {
        new_opaque_work: [
          { work_key: "w:other", credits_min: "5", node_ids: [] },
        ] as PrerequisitePath["new_opaque_work"],
        lit_members: ["m:root", "m:b"],
      }),
    );
    expect(obligation.lit.nodes).toEqual(new Set(["course:root"]));
    expect([...obligation.lit.edges]).toEqual([]);
    expect(obligation.rows.map((row) => row.kind)).toEqual(["opaque"]);
    // A listed course whose only drawn connection runs through a completed course stays dim,
    // because nothing lit floats alone, and its row still appears in the list.
    const chain: PrerequisiteGraphReport = {
      ...graph,
      display: {
        nodes: [
          courseNode("root", true),
          courseNode("spent"),
          courseNode("fresh"),
        ],
        edges: [
          edge("e:root-spent", "course:root", "course:spent", ["m:root"]),
          edge("e:spent-fresh", "course:spent", "course:fresh", ["m:fresh"]),
        ],
      },
    } as unknown as PrerequisiteGraphReport;
    const chainModel = buildGraphModel(chain, "en", []);
    const behind = path("exact", {
      new_courses: [
        { course: course("fresh", "3"), node_ids: ["course:fresh"] },
      ],
      total_new_credits: "3",
      covered_courses: [course("spent", "4")],
      lit_members: ["m:root", "m:fresh"],
    });
    const behindView = buildRouteView(
      behind,
      chainModel,
      buildRouteSummary(chain, behind, "en"),
    );
    expect(behindView.lit.nodes).toEqual(new Set(["course:root"]));
    expect([...behindView.lit.edges]).toEqual([]);
    expect(
      behindView.rows.map(
        (row) => row.kind === "course" && row.course.group_id,
      ),
    ).toEqual(["fresh"]);
    // A still-to-be-completed course drawn only as a hidden module member lights its module box,
    // and its own outside box stays dim because nothing lit floats alone.
    const moduleBox = "s:root:d:dddddddddddddddddddddddd";
    const hiddenReport: PrerequisiteGraphReport = {
      ...graph,
      solver: {
        ...graph.solver,
        courses: [course("root", "5"), course("hidden", "3")],
        modules: [
          {
            group_id: "mod",
            source_version_id: "version",
            module_type: "study_module",
            code: null,
            name_fi: null,
            name_en: "Hidden module",
          },
        ],
      },
      display: {
        nodes: [
          courseNode("root", true),
          displayNode({
            node_id: moduleBox,
            kind: "module",
            module_group_id: "mod",
            member_group_ids: ["hidden"],
          }),
        ],
        edges: [edge("e:root-mod", "course:root", moduleBox, ["m:root"])],
      },
    } as unknown as PrerequisiteGraphReport;
    const hiddenModel = buildGraphModel(hiddenReport, "en", []);
    const hidden = path("exact", {
      new_courses: [{ course: course("hidden", "3"), node_ids: [moduleBox] }],
      total_new_credits: "3",
      lit_members: ["m:root", "m:hidden"],
    });
    const hiddenView = buildRouteView(
      hidden,
      hiddenModel,
      buildRouteSummary(hiddenReport, hidden, "en"),
    );
    expect(hiddenView.lit.nodes).toEqual(new Set(["course:root", moduleBox]));
    expect([...hiddenView.lit.edges]).toEqual(["e:root-mod"]);
    // A module the chosen basis already fulfills, or one carrying the saved Complete mark, counts
    // as completed: it is not lit and it stops the lighting like a completed course.
    const moduleState = (nodeId: string, completed: boolean) => ({
      node_id: nodeId,
      is_excluded: false,
      manually_completed: completed,
      completed_by_courses: false,
      satisfied_by_basis: completed,
    });
    const states = [moduleState(moduleBox, true)];
    const completedModule = buildGraphModel(hiddenReport, "en", states);
    const underModule = buildRouteView(
      hidden,
      completedModule,
      buildRouteSummary(hiddenReport, hidden, "en"),
    );
    expect(underModule.lit.nodes).toEqual(new Set(["course:root"]));
    expect([...underModule.lit.edges]).toEqual([]);
    // An opened course the chosen basis already covers lights nothing, not even the root.
    const completedRoot = buildGraphModel(graph, "en", [
      {
        node_id: "course:root",
        is_excluded: false,
        manually_completed: false,
        completed_by_courses: true,
        satisfied_by_basis: true,
      },
    ]);
    const overRoot = buildRouteView(
      path("exact", {
        new_courses: [
          { course: course("fresh", "3"), node_ids: ["course:fresh"] },
        ],
        total_new_credits: "3",
        lit_members: ["m:root", "m:fresh"],
      }),
      completedRoot,
      buildRouteSummary(graph, path("exact"), "en"),
    );
    expect(overRoot.lit.nodes).toEqual(new Set());
    expect([...overRoot.lit.edges]).toEqual([]);
    // A problem box that is completed is dim like any other completed box.
    const noSolution = path("no_solution", {
      problems: [
        {
          node_id: "course:spent",
          support_id: null,
          fact_id: null,
          state: "no_solution",
          reason: "excluded_node",
          detail: null,
          referenced_group_id: "spent",
        },
      ],
    });
    const underProblem = buildRouteView(
      noSolution,
      buildGraphModel(graph, "en", [
        {
          node_id: "course:spent",
          is_excluded: false,
          manually_completed: false,
          completed_by_courses: true,
          satisfied_by_basis: true,
        },
      ]),
      buildRouteSummary(graph, noSolution, "en"),
    );
    expect(underProblem.lit.nodes).toEqual(new Set(["course:root"]));
    expect([...underProblem.lit.edges]).toEqual([]);
  });

  it("presents each of the six path states with its own rows, problems and missing course ids", () => {
    const courseEntry = {
      course: course("new", "3"),
      node_ids: ["course:new"],
    };
    const exactInput = path("exact", {
      new_courses: [courseEntry],
      total_new_credits: "3",
      selected_nodes: ["course:new"],
      lit_members: ["m:first"],
    });
    const build = (graph: PrerequisiteGraphReport, route: PrerequisitePath) =>
      buildRouteView(
        route,
        buildGraphModel(graph, "en", []),
        buildRouteSummary(graph, route, "en"),
      );
    const graph = graphReport();
    const exact = build(graph, exactInput);
    expect(exact.rows).toHaveLength(1);
    expect(exact.missingCourseIds).toEqual(["new"]);
    const approximateInput = path("approximate", {
      new_courses: [courseEntry],
      total_new_credits: "3",
      selected_nodes: ["course:new"],
      lit_members: ["m:first"],
    });
    const approximateView = build(graph, approximateInput);
    expect(approximateView.state).toBe("approximate");
    expect(approximateView.rows).toHaveLength(1);
    const failed = path("approximation_failed", {
      problems: [
        {
          node_id: orNode,
          support_id: null,
          fact_id: null,
          state: "unresolved",
          reason: "search_too_large",
          detail: null,
          referenced_group_id: null,
        },
      ],
    });
    const failedView = build(graph, failed);
    expect(failedView.problems[0]).toMatchObject({ nodeId: orNode });
    expect(failedView.rows).toEqual([]);
    expect(failedView.newCredits).toBeNull();
    expect(failedView.lit.nodes).toEqual(new Set(["course:root"]));
    const blocked = {
      node_id: "course:unused",
      support_id: null,
      fact_id: null,
      state: "no_solution",
      reason: "excluded_node",
      detail: null,
      referenced_group_id: "unused",
    };
    const noSolution = path("no_solution", {
      blocked_excluded_group_ids: ["unused"],
      blocked_excluded_node_keys: [orNode],
      problems: [blocked, blocked],
    });
    const noSolutionView = build(graph, noSolution);
    expect(noSolutionView.problems).toHaveLength(1);
    expect(noSolutionView.newCredits).toBeNull();
    expect(noSolutionView.lit.nodes).toEqual(
      new Set(["course:root", "course:unused", orNode]),
    );
    const renderPanel = (view: ReturnType<typeof buildRouteSummary>) => {
      const session: MinimumRouteSession = {
        result: noSolution,
        calculating: false,
        error: null,
        expanded: false,
        find() {},
        clear() {},
        setExpanded() {},
      };
      const html = renderToStaticMarkup(
        createElement(
          StoreContext.Provider,
          { value: createBrowserStore(localStorage) },
          createElement(
            WebFeaturesContext.Provider,
            {
              value: {
                embeddings_enabled: true,
                inference_enabled: true,
                prerequisites_enabled: true,
                dataset_identity: "synthetic-dataset",
                display_label: "example-uni",
                university_names: {
                  en: "Example University",
                  fi: "Esimerkkiyliopisto",
                },
                source_attribution: {
                  en: "Source attribution",
                  fi: "Lähdemerkintä",
                },
                assumed_course_credits: "5",
                instance_key: "test-site",
                study_plan_script: null,
                study_plan_formats: [],
              },
            },
            createElement(
              ReadCacheContext.Provider,
              {
                value: new ReadCache("synthetic-dataset", READ_CACHE_CAPACITY),
              },
              createElement(
                NoticeProvider,
                null,
                createElement(RoutePanel, { view, route: session }),
              ),
            ),
          ),
        ),
      );
      const element = document.createElement("div");
      element.innerHTML = html;
      return element;
    };
    const problemList =
      renderPanel(noSolutionView).querySelector(".route-problems")!;
    expect(problemList.textContent).toContain("unused");
    expect(problemList.querySelectorAll("li")).toHaveLength(1);
    const unresolved = path("unresolved", {
      problems: [
        {
          ...blocked,
          node_id: orNode,
          state: "unresolved",
        },
        {
          ...blocked,
          node_id: orNode,
          state: "unresolved",
        },
        {
          ...blocked,
          node_id: orNode,
          state: "unresolved",
          detail: "second location",
        },
      ],
    });
    const unresolvedView = build(graph, unresolved);
    expect(unresolvedView.problems.map((problem) => problem.identity)).toEqual([
      `${orNode}|excluded_node|`,
      `${orNode}|excluded_node|second location`,
    ]);
    expect(unresolvedView.problems.map((problem) => problem.title)).toEqual([
      "OR",
      "OR",
    ]);
    expect(unresolvedView.lit.nodes.has(orNode)).toBe(true);
    const shortfall = path("shortfall", {
      new_courses: [courseEntry],
      total_new_credits: "3",
      selected_nodes: ["course:new"],
      lit_members: ["m:first"],
      shortfalls: [
        {
          kind: "cardinality",
          node_id: orNode,
          support_id: null,
          required_count: 2,
          achieved_count: 1,
          required_credits: null,
          achieved_credits: null,
        },
      ],
    });
    const shortfallView = build(graph, shortfall);
    expect(shortfallView.rows).toHaveLength(1);
    expect(shortfallView.missingCourseIds).toEqual(["new"]);
    expect(shortfallView.shortfalls).toEqual([
      { title: "OR", text: "Courses: 1 of 2" },
    ]);
    expect(
      renderPanel(shortfallView).querySelector(".route-problems")?.textContent,
    ).toContain("Courses: 1 of 2");
    const zero = path("exact", { total_new_credits: "0" });
    expect(build(graph, zero).rows).toEqual([]);
  });
});
