/**
 * JSON contracts of the served read requests and reports, including the prerequisite graph report
 * and its solver structure.
 *
 * The types that mirror a server model come from `./generated`, which the command
 * `uv run python scripts/generate_web_types.py` writes, and are re-exported here under the names
 * the browser uses. Only types that exist in the browser alone are written here.
 */
import type { DisplayLanguage } from "../state/types";
import type * as Generated from "./generated";

/** The official module types the server serves. */
export type ModuleType = Generated.ModuleType;

/** Makes every array at every depth read-only, so a server list is never mutated in place. */
export type DeepReadonly<T> = T extends readonly (infer Item)[]
  ? readonly DeepReadonly<Item>[]
  : T extends object
    ? { [Key in keyof T]: DeepReadonly<T[Key]> }
    : T;

/** Official course identity and display summary. */
export type CourseSummary = DeepReadonly<Generated.CourseSummary>;
/** Request for official course summaries by identifier. */
export type CourseSummariesRequest =
  DeepReadonly<Generated.CourseSummariesRequest>;
/** Official course summaries with serving dataset identity. */
export type CourseSummariesReport =
  DeepReadonly<Generated.CourseSummariesReport>;
/** Canonical course identities for a comparison request. */
export type ComparisonRequest = DeepReadonly<Generated.ComparisonRequest>;
/** Official module identity and display summary. */
export type ModuleSummary = DeepReadonly<Generated.ModuleSummary>;
/** One official course identity a local narrowing filter matches and displays. */
export type CatalogueCourse = DeepReadonly<Generated.NarrowingCourse>;
/** One exact official module version a local narrowing filter matches and displays. */
export type CatalogueModule = Pick<
  ModuleSummary,
  | "group_id"
  | "source_version_id"
  | "module_type"
  | "code"
  | "name_fi"
  | "name_en"
> &
  DeepReadonly<
    Pick<
      Generated.NarrowingModuleVersion,
      | "validity_start"
      | "validity_end"
      | "curriculum_periods"
      | "selected_by_policy"
    >
  >;
/** The full official catalogue every narrowing surface filters locally. */
export type CatalogueReport = DeepReadonly<Generated.CatalogueReport>;
/** The small catalogue report Search needs for its filter controls. */
export type CatalogueFiltersReport =
  DeepReadonly<Generated.CatalogueFiltersReport>;
/** The sorted five-byte plan-link keys of the served catalogue. */
export type PlanKeysReport = DeepReadonly<Generated.PlanKeysReport>;
/** The fixed filter options the serving build writes for both search sides. */
export type CatalogueFilterOptions =
  DeepReadonly<Generated.CatalogueFilterOptions>;
/**
 * One local module-search row: the canonical group with every stored candidate and the display
 * fields of one candidate.
 *
 * The row names no selected version. `candidates` holds every stored version of the group, with
 * the policy versions first and each candidate marked `selected_by_policy`. The top-level display
 * fields come from the candidate that represents the group in the result order.
 */
export type ModuleLookupGroup = Pick<
  ModuleSummary,
  "group_id" | "module_type" | "code" | "name_fi" | "name_en"
> & { candidates: CatalogueReport["modules"][number]["candidates"] };
/** Results from a local course lookup over the served catalogue. */
export type LocalCourseLookupReport = { results: readonly CatalogueCourse[] };
/** Results from a local module lookup over the served catalogue. */
export type LocalModuleLookupReport = {
  results: readonly ModuleLookupGroup[];
};
/** One official structure rule and its resolved child. */
export type StructureRule = DeepReadonly<Generated.StudyStructureRule>;
/** One official module with its target credits and structure rule. */
export type StructureModule = DeepReadonly<Generated.StudyStructureModule>;
/** Batched study structures and unresolved root selections. */
export type StudyStructuresReport =
  DeepReadonly<Generated.StudyStructuresReport>;
/**
 * One root structure with its academic year, in the form the browser stores per root. No route
 * serves it: it is built from the roots of a batched structure report.
 *
 * `member_group_ids` names the member course identities the server's one member walk returned for
 * the root, in its order. The report's own rule tree carries their course cards.
 */
export type StudyStructureReport = {
  readonly academic_year_start: StudyStructuresReport["academic_year_start"];
  readonly root: StructureModule;
  readonly member_group_ids: readonly string[];
};
/**
 * The local full prerequisite calculation snapshot: the live profile inputs a route calculation
 * reads, including the graph-only node marks.
 */
export type PrerequisitesRequest = {
  target_code: string;
  completed_codes: readonly string[];
  selected_codes: readonly string[];
  excluded_codes: readonly string[];
  include_recommended: boolean;
  include_inferred: boolean;
  active_only: boolean;
  basis: Generated.PrerequisiteCalculationBasis;
  completed_node_keys: readonly string[];
  excluded_node_keys: readonly string[];
};
/**
 * The structural graph inputs. Under Active only, an inactive course in the selected or completed
 * set stays in the drawing where the graph reaches it, and the opened root is drawn whether or not
 * it is active.
 */
export type PrerequisiteGraphRequest = DeepReadonly<
  Required<Generated.PrerequisiteGraphRequest>
>;
/** Provenance fact bound to a solver source use. */
export type SolverFact = DeepReadonly<Generated.PrerequisiteSourceFact>;
/** One interned prerequisite calculation piece. */
export type SolverPiece = DeepReadonly<Generated.PrerequisitePiece>;
/** One ordered prerequisite source use and its child uses. */
export type SolverUse = DeepReadonly<Generated.PrerequisiteSourceUse>;
/** One scoped solver support and its drawn node bindings. */
export type SolverSupportBinding =
  DeepReadonly<Generated.PrerequisiteSupportBinding>;
/** Native prerequisite structure consumed by the browser route solver. */
export type SolverStructure =
  DeepReadonly<Generated.PrerequisiteSolverStructure>;
/** One node in the projected prerequisite drawing. */
export type GraphDisplayNode = DeepReadonly<Generated.PrerequisiteDisplayNode>;
/** One graph node's completion, exclusion and satisfaction state. */
export type GraphNodeState = {
  node_id: string;
  is_excluded: boolean;
  manually_completed: boolean;
  completed_by_courses: boolean;
  satisfied_by_basis: boolean;
};
/** Projected prerequisite drawing nodes and connections. */
export type GraphDisplay = DeepReadonly<Generated.PrerequisiteDrawingGraph>;
/** Outcomes returned by the minimum-route solver. */
export type PrerequisitePathState =
  | "exact"
  | "approximate"
  | "approximation_failed"
  | "unresolved"
  | "no_solution"
  | "shortfall";
/** One course selected by a minimum route. */
export type PathCourse = {
  course: CourseSummary;
  node_ids: readonly string[];
};
/** One opaque minimum-route work item. */
export type PathOpaqueWork = {
  work_key: string;
  credits_min: string;
  node_ids: readonly string[];
};
/** One located minimum-route credit or count shortfall. */
export type PathShortfall = {
  kind: "all_mandatory" | "cardinality" | "credits" | "course_count";
  node_id: string;
  support_id: string | null;
  required_count: number | null;
  achieved_count: number | null;
  count_deficit: number | null;
  required_credits: string | null;
  achieved_credits: string | null;
  credit_deficit: string | null;
};
/** One located minimum-route problem. */
export type PathProblem = {
  node_id: string;
  support_id: string | null;
  fact_id: string | null;
  state: "no_solution" | "unresolved" | "shortfall";
  reason: string;
  detail: string | null;
  referenced_group_id: string | null;
};
/** Complete minimum-route result for one prerequisite structure. */
export type PrerequisitePath = {
  state: PrerequisitePathState;
  new_courses: readonly PathCourse[];
  total_new_credits: string | null;
  new_opaque_work: readonly PathOpaqueWork[];
  selected_nodes: readonly string[];
  lit_members: readonly string[];
  covered_courses: readonly CourseSummary[];
  facts: readonly SolverFact[];
  shortfalls: readonly PathShortfall[];
  blocked_excluded_group_ids: readonly string[];
  blocked_excluded_node_keys: readonly string[];
  problems: readonly PathProblem[];
  /** Whether the result counts a course with no official minimum at the assumed credit value. */
  uses_assumed_credits: boolean;
};
/**
 * The graph read's native report: its solver structure, permitted display and drawing allowance.
 * `dataset_identity` names the serving dataset the read resolved, `max_compact_nodes` is the
 * configured solver allocation limit the browser worker applies, and `assumed_course_credits` is
 * the configured credit value a course with no official minimum contributes. An explicit Find
 * calculates the route from `solver` in a browser worker.
 */
export type PrerequisiteGraphReport =
  DeepReadonly<Generated.PrerequisiteGraphReport>;
/** Categories returned by course comparison. */
export type ComparisonVerdict = NonNullable<CourseComparisonReport["verdict"]>;
/** Similarity measurements returned for a course comparison. */
export type ComparisonMeters = DeepReadonly<Generated.ComparisonMeters>;
/** Backend course comparison report. */
export type CourseComparisonReport =
  DeepReadonly<Generated.CourseComparisonReport>;
/** Search methods that can contribute a result. */
export type SearchMethod = UnifiedSearchReport["tier_priority"][number];
/** Unified course-search request. */
export type SearchRequest = DeepReadonly<Generated.SearchRequest> & {
  include_inactive: boolean;
};
/** One unified course-search result and its match scores. */
export type UnifiedCourseSearchResult =
  DeepReadonly<Generated.UnifiedCourseSearchResult>;
/** Unified course-search report and its configured method order. */
export type UnifiedSearchReport = DeepReadonly<Generated.UnifiedSearchReport>;
/** Module-search request. */
export type ModuleSearchRequest = DeepReadonly<Generated.ModuleSearchRequest>;
/** One module-search result and its match scores. */
export type ModuleSearchResult = DeepReadonly<Generated.ModuleSearchResult>;
/** One module-search report and its configured method order. */
export type ModuleSearchReport = DeepReadonly<Generated.ModuleSearchReport>;
/** The Prerequisites covered filter's inputs. */
export type PrerequisitesCoveredRequest =
  DeepReadonly<Generated.PrerequisitesCoveredRequest>;
/** The Prerequisites covered filter's answer: the covered canonical identities. */
export type PrerequisitesCoveredReport =
  DeepReadonly<Generated.PrerequisitesCoveredReport>;

/** Inputs of the Recommended courses command, every one of them set. */
export type RecommendationsRequest = DeepReadonly<
  Required<Generated.RecommendationsRequest>
>;
/** Inputs shared by the next-course and recommendation commands, every one of them set. */
export type DiscoveryRequest = DeepReadonly<
  Required<Generated.NextCoursesRequest>
>;
/** One next-course discovery result. */
export type NextCourseResult = DeepReadonly<Generated.NextCourseResult>;
/** Next-course discovery report. */
export type NextCoursesReport = DeepReadonly<Generated.NextCoursesReport>;
/** One similarity recommendation for a course basis. */
export type SimilarityRecommendation =
  DeepReadonly<Generated.SimilarityRecommendation>;
/** Similarity recommendation report. */
export type RecommendationsReport =
  DeepReadonly<Generated.RecommendationsReport>;
/** Recommended-modules request. */
export type RecommendedModulesRequest =
  DeepReadonly<Generated.RecommendedModulesRequest>;
/** One module recommendation with its similarity to the basis vector. */
export type RecommendedModule = DeepReadonly<Generated.RecommendedModule>;
/** Recommended-modules report with its effective minimum score. */
export type RecommendedModulesReport =
  DeepReadonly<Generated.RecommendedModulesReport>;
/**
 * The site's three served feature switches, the identity of the dataset it serves, its display
 * label, the configured university's names, its curriculum source attribution, the configured
 * assumed course credit value and the configured study-plan import script and formats.
 */
export type WebFeatures = DeepReadonly<Generated.WebFeaturesReport>;
/** Display language values used by API requests and reports. */
export type { DisplayLanguage };
