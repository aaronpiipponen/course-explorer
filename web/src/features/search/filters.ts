/** The stored filter state of the two Search sides, the pure predicates that narrow a held report, and the credit-range bounds and clamping helpers. */
import type {
  CatalogueFilterOptions,
  ModuleSearchReport,
  ModuleType,
  UnifiedSearchReport,
} from "../../api/types";
import type { UiTextKey } from "../../shared/wording";
import type { SearchSide } from "./state";
import type { SearchSideReport } from "./useSearch";

/** Which coverage answer the Prerequisites covered filter keeps. */
export type PrerequisitesCovered = "any" | "partly" | "all";

/** The stored filter values both Search sides read. */
export type SearchFilters = {
  hideCompleted: boolean;
  hideSelected: boolean;
  courseCreditsMin: number | null;
  courseCreditsMax: number | null;
  courseAcademicYear: number | null;
  prerequisitesCovered: PrerequisitesCovered;
  prerequisitesBasis: "completed" | "selected";
  moduleType: ModuleType | null;
  moduleCreditsMin: number | null;
  moduleCreditsMax: number | null;
  moduleAcademicYear: number | null;
};

/** Build the default filter state, where every control is unset. */
export function initialSearchFilters(): SearchFilters {
  return {
    hideCompleted: false,
    hideSelected: false,
    courseCreditsMin: null,
    courseCreditsMax: null,
    courseAcademicYear: null,
    prerequisitesCovered: "any",
    prerequisitesBasis: "completed",
    moduleType: null,
    moduleCreditsMin: null,
    moduleCreditsMax: null,
    moduleAcademicYear: null,
  };
}

/** Return whether one stored credit range overlaps the filter's range. */
function rangePasses(
  creditsMin: string | null,
  creditsMax: string | null,
  filterMin: number | null,
  filterMax: number | null,
): boolean {
  // A missing credit value passes every slider position.
  if (creditsMin === null) return true;
  const lowest = Number(creditsMin);
  const highest = creditsMax === null ? lowest : Number(creditsMax);
  return (
    (filterMax === null || lowest <= filterMax) &&
    (filterMin === null || highest >= filterMin)
  );
}

/**
 * Return whether the stored course filters keep every course of a report.
 *
 * Active only is the server's answer and is not one of these filters. Prerequisites covered narrows
 * only when it is not `any`.
 */
function courseFiltersIdle(filters: SearchFilters): boolean {
  return (
    !filters.hideCompleted &&
    !filters.hideSelected &&
    filters.courseCreditsMin === null &&
    filters.courseCreditsMax === null &&
    filters.courseAcademicYear === null &&
    filters.prerequisitesCovered === "any"
  );
}

/**
 * Narrow a course report by the stored course filters, keeping the report's other fields and its
 * result order. A report that no course filter narrows is returned as it is.
 *
 * `coverageGroupIds` is the Prerequisites covered answer for the current basis and mode. A null set
 * keeps no course while the filter asks for coverage.
 */
export function filterCourses(
  report: UnifiedSearchReport,
  filters: SearchFilters,
  sets: { completed: readonly string[]; selected: readonly string[] },
  coverageGroupIds: ReadonlySet<string> | null,
): UnifiedSearchReport {
  if (courseFiltersIdle(filters)) return report;
  const completed = new Set(sets.completed);
  const selected = new Set(sets.selected);
  return {
    ...report,
    results: report.results.filter((result) => {
      const groupId = result.course.group_id;
      if (filters.hideCompleted && completed.has(groupId)) return false;
      if (filters.hideSelected && selected.has(groupId)) return false;
      if (
        !rangePasses(
          result.course.credits_min,
          result.course.credits_max,
          filters.courseCreditsMin,
          filters.courseCreditsMax,
        )
      )
        return false;
      if (
        filters.courseAcademicYear !== null &&
        !result.academic_year_starts.includes(filters.courseAcademicYear)
      )
        return false;
      if (
        filters.prerequisitesCovered !== "any" &&
        (coverageGroupIds === null || !coverageGroupIds.has(groupId))
      )
        return false;
      return true;
    }),
  };
}

/**
 * Narrow a module report by the stored module filters, keeping one row per module group.
 *
 * `moduleYear` is the stored year, where null means **Any**. A stated year keeps only rows that
 * hold that year, with the smallest `version_rank` among them. **Any** keeps the row with the
 * smallest `any_year_rank`. The kept row stays in its report position.
 */
export function filterModules(
  report: ModuleSearchReport,
  filters: SearchFilters,
  moduleYear: number | null,
): ModuleSearchReport {
  const byGroup = new Map<string, ModuleSearchReport["results"][number][]>();
  for (const result of report.results) {
    const groupId = result.module.group_id;
    const rows = byGroup.get(groupId);
    if (rows === undefined) byGroup.set(groupId, [result]);
    else rows.push(result);
  }
  const kept = new Map<string, ModuleSearchReport["results"][number]>();
  for (const [groupId, rows] of byGroup) {
    const row = selectModuleRow(rows, moduleYear);
    if (row === null) continue;
    if (
      filters.moduleType !== null &&
      row.module.module_type !== filters.moduleType
    )
      continue;
    if (
      !rangePasses(
        row.module.credits_min,
        row.module.credits_max,
        filters.moduleCreditsMin,
        filters.moduleCreditsMax,
      )
    )
      continue;
    kept.set(groupId, row);
  }
  return {
    ...report,
    results: report.results.filter(
      (result) => kept.get(result.module.group_id) === result,
    ),
  };
}

/** Return the row with the smallest version rank among rows of one module group. */
function newestModuleRow(
  rows: readonly ModuleSearchReport["results"][number][],
): ModuleSearchReport["results"][number] {
  return rows.reduce((newest, row) =>
    row.version_rank < newest.version_rank ? row : newest,
  );
}

/**
 * Pick one version for a module group under a stated year or **Any**.
 *
 * A stated year keeps only a version that holds that year and the smallest `version_rank` among
 * them. **Any** keeps the row with the smallest `any_year_rank`, and the first of equal ranks.
 */
function selectModuleRow(
  rows: readonly ModuleSearchReport["results"][number][],
  moduleYear: number | null,
): ModuleSearchReport["results"][number] | null {
  if (moduleYear !== null) {
    const matching = rows.filter((row) =>
      row.academic_year_starts.includes(moduleYear),
    );
    return matching.length > 0 ? newestModuleRow(matching) : null;
  }
  return rows.reduce((first, row) =>
    row.any_year_rank < first.any_year_rank ? row : first,
  );
}

/** Narrow the showing side's held report, or keep an absent report absent. */
export function filterSearchReport(
  report: SearchSideReport | null,
  filters: SearchFilters,
  sets: { completed: readonly string[]; selected: readonly string[] },
  coverageGroupIds: ReadonlySet<string> | null,
  moduleYear: number | null,
): SearchSideReport | null {
  if (report === null) return null;
  if (report.side === "courses")
    return courseFiltersIdle(filters)
      ? report
      : {
          side: "courses",
          report: filterCourses(report.report, filters, sets, coverageGroupIds),
        };
  return {
    side: "modules",
    report: filterModules(report.report, filters, moduleYear),
  };
}

/**
 * Name the filters that narrow one side's results, in the order the filter list shows them.
 *
 * The names are the wording keys of the filter labels. A module year counts whenever one is stored.
 * **Any** is the default.
 */
export function narrowingFilterKeys(
  side: SearchSide,
  filters: SearchFilters,
  activeOnly: boolean,
): UiTextKey[] {
  const keys: UiTextKey[] = [];
  if (activeOnly) keys.push("Active only");
  if (side === "courses") {
    if (filters.hideCompleted) keys.push("Hide completed");
    if (filters.hideSelected) keys.push("Hide selected");
    if (filters.courseCreditsMin !== null || filters.courseCreditsMax !== null)
      keys.push("Credits");
    if (filters.courseAcademicYear !== null) keys.push("Academic year");
    if (filters.prerequisitesCovered !== "any")
      keys.push("Prerequisites covered");
    return keys;
  }
  if (filters.moduleCreditsMin !== null || filters.moduleCreditsMax !== null)
    keys.push("Credits");
  if (filters.moduleAcademicYear !== null) keys.push("Academic year");
  if (filters.moduleType !== null) keys.push("Type");
  return keys;
}

/**
 * Count the filters that differ from the side's defaults.
 *
 * `activeOnly` adds one on both sides when it is false, because its switch is on both filter
 * lists. `filters` is the effective state, so a Prerequisites covered value counts only while the
 * control applies.
 */
export function activeFilterCount(
  filters: SearchFilters,
  activeOnly: boolean,
  side: SearchSide,
): number {
  if (side === "courses") {
    let count = activeOnly ? 0 : 1;
    if (filters.hideCompleted) count += 1;
    if (filters.hideSelected) count += 1;
    if (filters.courseCreditsMin !== null || filters.courseCreditsMax !== null)
      count += 1;
    if (filters.courseAcademicYear !== null) count += 1;
    if (filters.prerequisitesCovered !== "any") count += 1;
    return count;
  }
  let count = activeOnly ? 0 : 1;
  if (filters.moduleType !== null) count += 1;
  if (filters.moduleCreditsMin !== null || filters.moduleCreditsMax !== null)
    count += 1;
  if (filters.moduleAcademicYear !== null) count += 1;
  return count;
}

/** One side's lowest and highest credit value among a result set. */
export type CreditBounds = { min: number; max: number };

/**
 * Return the stored credit pair of one side, with a bound at its track end stored as unset.
 *
 * `bounds` is the side's track range. A low at `bounds.min` and a high at `bounds.max` store
 * `null`, so neither narrows the results.
 */
export function creditPatch(
  side: SearchSide,
  low: number,
  high: number,
  bounds: CreditBounds,
): Partial<SearchFilters> {
  const min = low === bounds.min ? null : low;
  const max = high === bounds.max ? null : high;
  return side === "courses"
    ? { courseCreditsMin: min, courseCreditsMax: max }
    : { moduleCreditsMin: min, moduleCreditsMax: max };
}

/**
 * Return the lowest and highest credits stated by the supplied pairs.
 *
 * An entry whose minimum is `null` states no credit value and is skipped. Each upper bound
 * falls back to the entry's own minimum. Returns `null` when no entry states a credit value.
 */
function creditPairBounds(
  pairs: readonly (readonly [string | null, string | null])[],
): CreditBounds | null {
  let min: number | null = null;
  let max: number | null = null;
  for (const [lowText, highText] of pairs) {
    if (lowText === null) continue;
    const low = Number(lowText);
    const high = highText === null ? low : Number(highText);
    min = min === null ? low : Math.min(min, low);
    max = max === null ? high : Math.max(max, high);
  }
  return min === null || max === null ? null : { min, max };
}

/** Return the whole-catalogue credit bounds of one side from the filter options, or `null`. */
export function catalogueCreditBounds(
  side: SearchSide,
  options: CatalogueFilterOptions | null,
): CreditBounds | null {
  if (options === null) return null;
  const min =
    side === "courses"
      ? options.course_credits_min
      : options.module_credits_min;
  const max =
    side === "courses"
      ? options.course_credits_max
      : options.module_credits_max;
  return min === null || max === null
    ? null
    : { min: Number(min), max: Number(max) };
}

/**
 * Return the credit bounds of the showing side's held report with every active browser filter
 * applied except the Credits filter.
 *
 * The four credit filter fields are cleared before the existing `filterCourses` or `filterModules`
 * selection runs, so dragging the Credits handles never changes the returned ends. The module
 * side covers the one row per group that `filterModules` selects under the effective module year.
 * Returns `null` when the kept results state no credit value.
 */
export function searchCreditBounds(
  report: SearchSideReport,
  filters: SearchFilters,
  sets: { completed: readonly string[]; selected: readonly string[] },
  coverageGroupIds: ReadonlySet<string> | null,
  moduleYear: number | null,
): CreditBounds | null {
  const otherFilters: SearchFilters = {
    ...filters,
    courseCreditsMin: null,
    courseCreditsMax: null,
    moduleCreditsMin: null,
    moduleCreditsMax: null,
  };
  if (report.side === "courses") {
    const kept = filterCourses(
      report.report,
      otherFilters,
      sets,
      coverageGroupIds,
    );
    return creditPairBounds(
      kept.results.map(
        (result) =>
          [result.course.credits_min, result.course.credits_max] as const,
      ),
    );
  }
  const kept = filterModules(report.report, otherFilters, moduleYear);
  return creditPairBounds(
    kept.results.map(
      (result) =>
        [result.module.credits_min, result.module.credits_max] as const,
    ),
  );
}

/**
 * Return the stored credit patch when one side's stored pair lies outside the supplied bounds.
 *
 * Returns `null` while every stored non-null bound is inside the bounds. A bound outside
 * clamps to the nearest end and maps through `creditPatch`, so a low clamped onto the low
 * bound's minimum or a high clamped onto the high bound's maximum stores as unset.
 */
export function clampSearchCredits(
  filters: SearchFilters,
  side: SearchSide,
  bounds: CreditBounds,
): Partial<SearchFilters> | null {
  const low =
    side === "courses" ? filters.courseCreditsMin : filters.moduleCreditsMin;
  const high =
    side === "courses" ? filters.courseCreditsMax : filters.moduleCreditsMax;
  const inside = (value: number | null) =>
    value === null || (value >= bounds.min && value <= bounds.max);
  if (inside(low) && inside(high)) return null;
  const clamp = (value: number) =>
    Math.min(Math.max(value, bounds.min), bounds.max);
  return creditPatch(
    side,
    low === null ? bounds.min : clamp(low),
    high === null ? bounds.max : clamp(high),
    bounds,
  );
}
