/** Contract of the stored search filters and the pure predicates that narrow a held report. */
import { describe, expect, it } from "vitest";
import type {
  CatalogueFilterOptions,
  ModuleSearchReport,
  ModuleSummary,
  UnifiedCourseSearchResult,
  UnifiedSearchReport,
} from "../../api/types";
import {
  activeFilterCount,
  catalogueCreditBounds,
  clampSearchCredits,
  filterCourses,
  filterModules,
  initialSearchFilters,
  narrowingFilterKeys,
  searchCreditBounds,
} from "./filters";

const identity = "synthetic-dataset";

function course(
  groupId: string,
  creditsMin: string | null,
  creditsMax: string | null,
  academicYearStarts: number[],
): UnifiedCourseSearchResult {
  return {
    course: {
      group_id: groupId,
      name_fi: null,
      name_en: `Course ${groupId}`,
      code: groupId.toUpperCase(),
      credits_min: creditsMin,
      credits_max: creditsMax,
      is_active: true,
      official_url: `https://example.invalid/${groupId}`,
    },
    match_sources: ["substring"],
    fuzzy_score: null,
    semantic_score: null,
    academic_year_starts: academicYearStarts,
  };
}

function courseReport(
  results: UnifiedCourseSearchResult[],
): UnifiedSearchReport {
  return {
    dataset_identity: identity,
    display_language: "en",
    semantic_min_score: 0.5,
    fuzzy_min_score: 0.7,
    include_inactive: false,
    semantic_available: true,
    tier_priority: ["exact_code", "substring", "fuzzy_name", "semantic"],
    results,
  };
}

function module(
  groupId: string,
  moduleType: ModuleSummary["module_type"],
  creditsMin: string | null,
  creditsMax: string | null,
  academicYearStarts: number[],
  versionRank = 0,
  versionId = `${groupId}-v1`,
  anyYearRank = versionRank,
): ModuleSearchReport["results"][number] {
  return {
    module: {
      group_id: groupId,
      source_version_id: versionId,
      module_type: moduleType,
      code: groupId.toUpperCase(),
      name_fi: null,
      name_en: `Module ${versionId}`,
      credits_min: creditsMin,
      credits_max: creditsMax,
    },
    match_sources: ["substring"],
    fuzzy_score: null,
    semantic_score: null,
    academic_year_starts: academicYearStarts,
    version_rank: versionRank,
    any_year_rank: anyYearRank,
  };
}

function moduleReport(
  results: ModuleSearchReport["results"],
): ModuleSearchReport {
  return {
    dataset_identity: identity,
    display_language: "en",
    semantic_min_score: 0.35,
    fuzzy_min_score: 0.7,
    semantic_available: true,
    tier_priority: ["exact_code", "substring", "fuzzy_name", "semantic"],
    results,
  };
}

function courseIds(report: UnifiedSearchReport): string[] {
  return report.results.map((result) => result.course.group_id);
}

function moduleIds(report: ModuleSearchReport): string[] {
  return report.results.map((result) => result.module.group_id);
}

describe("search filters", () => {
  it("narrows courses and modules by the stored filters", () => {
    const courseResults = courseReport([
      course("c1", "5", null, [2026]),
      course("c2", "10", "15", [2025]),
      course("c3", null, null, []),
      course("c4", "20", "25", [2026]),
    ]);
    const sets = { completed: ["c1"], selected: ["c1", "c2"] };

    // Hide completed leaves the selected but uncompleted course visible.
    const hideCompleted = filterCourses(
      courseResults,
      { ...initialSearchFilters(), hideCompleted: true },
      sets,
      null,
    );
    expect(courseIds(hideCompleted)).toEqual(["c2", "c3", "c4"]);

    // Hide selected drops both the completed and the planned course.
    expect(
      courseIds(
        filterCourses(
          courseResults,
          {
            ...initialSearchFilters(),
            hideCompleted: true,
            hideSelected: true,
          },
          sets,
          null,
        ),
      ),
    ).toEqual(["c3", "c4"]);

    // A missing credit value passes the slider and a range passes on overlap.
    expect(
      courseIds(
        filterCourses(
          courseResults,
          {
            ...initialSearchFilters(),
            courseCreditsMin: 12,
            courseCreditsMax: 18,
          },
          sets,
          null,
        ),
      ),
    ).toEqual(["c2", "c3"]);

    // A year keeps only a course whose stored years include it.
    expect(
      courseIds(
        filterCourses(
          courseResults,
          { ...initialSearchFilters(), courseAcademicYear: 2025 },
          sets,
          null,
        ),
      ),
    ).toEqual(["c2"]);

    // Coverage keeps only the answer's members, and an absent answer keeps none.
    expect(
      courseIds(
        filterCourses(
          courseResults,
          { ...initialSearchFilters(), prerequisitesCovered: "all" },
          sets,
          new Set(["c1", "c4"]),
        ),
      ),
    ).toEqual(["c1", "c4"]);
    expect(
      courseIds(
        filterCourses(
          courseResults,
          { ...initialSearchFilters(), prerequisitesCovered: "partly" },
          sets,
          null,
        ),
      ),
    ).toEqual([]);

    const moduleResults = moduleReport([
      module("m1", "StudyModule", "5", "10", [2026]),
      // A version whose years hold the build year passes that year's filter.
      module("m2", "DegreeProgramme", null, null, [2026]),
      module("m3", "GroupingModule", "20", "30", [2025]),
    ]);

    // A module type keeps only its own type.
    expect(
      moduleIds(
        filterModules(
          moduleResults,
          { ...initialSearchFilters(), moduleType: "StudyModule" },
          2026,
        ),
      ),
    ).toEqual(["m1"]);

    // A missing module credit value passes, and a range passes on overlap.
    expect(
      moduleIds(
        filterModules(
          moduleResults,
          {
            ...initialSearchFilters(),
            moduleCreditsMin: 8,
            moduleCreditsMax: 12,
          },
          2026,
        ),
      ),
    ).toEqual(["m1", "m2"]);

    // One row per module group: m2 is kept at the build year and m3 is dropped.
    expect(
      moduleIds(filterModules(moduleResults, initialSearchFilters(), 2026)),
    ).toEqual(["m1", "m2"]);

    // Active only off and every course filter count once each.
    expect(activeFilterCount(initialSearchFilters(), true, "courses")).toBe(0);
    expect(
      activeFilterCount(
        {
          ...initialSearchFilters(),
          hideCompleted: true,
          hideSelected: true,
          courseCreditsMin: 5,
          courseAcademicYear: 2025,
          prerequisitesCovered: "all",
        },
        false,
        "courses",
      ),
    ).toBe(6);

    // A module type, a credit bound, a non-default year and Active only count once each.
    expect(
      activeFilterCount(
        {
          ...initialSearchFilters(),
          moduleType: "StudyModule",
          moduleCreditsMax: 20,
          moduleAcademicYear: 2025,
        },
        true,
        "modules",
      ),
    ).toBe(3);
    expect(
      activeFilterCount(
        { ...initialSearchFilters(), moduleAcademicYear: 2026 },
        true,
        "modules",
      ),
    ).toBe(1);
    expect(activeFilterCount(initialSearchFilters(), false, "modules")).toBe(1);
    // The module filter names follow the panel order: Active only, Credits, Academic year, Type.
    expect(
      narrowingFilterKeys(
        "modules",
        {
          ...initialSearchFilters(),
          moduleType: "StudyModule",
          moduleCreditsMax: 20,
          moduleAcademicYear: 2025,
        },
        true,
      ),
    ).toEqual(["Active only", "Credits", "Academic year", "Type"]);

    // The kept results set each side's slider ends and the catalogue sets its fallback bounds.
    const courseSide = { side: "courses", report: courseResults } as const;
    expect(
      searchCreditBounds(
        courseSide,
        {
          ...initialSearchFilters(),
          courseCreditsMin: 12,
          courseCreditsMax: 18,
          hideCompleted: true,
        },
        sets,
        null,
        null,
      ),
    ).toEqual({ min: 10, max: 25 });

    const moduleSide = { side: "modules", report: moduleResults } as const;
    expect(
      searchCreditBounds(
        moduleSide,
        { ...initialSearchFilters(), moduleType: "GroupingModule" },
        sets,
        null,
        2025,
      ),
    ).toEqual({ min: 20, max: 30 });

    expect(
      searchCreditBounds(
        courseSide,
        { ...initialSearchFilters(), courseAcademicYear: 2024 },
        sets,
        null,
        null,
      ),
    ).toBeNull();
    const options: CatalogueFilterOptions = {
      academic_year_start: 2026,
      course_academic_years: [2026],
      module_academic_years: [2026],
      course_credits_min: "0",
      course_credits_max: "30",
      module_credits_min: "0",
      module_credits_max: "60",
      credit_filter_step: "0.5",
      module_types: ["StudyModule"],
    };
    expect(catalogueCreditBounds("courses", options)).toEqual({
      min: 0,
      max: 30,
    });

    expect(
      clampSearchCredits(
        {
          ...initialSearchFilters(),
          moduleCreditsMin: 25,
          moduleCreditsMax: 30,
        },
        "modules",
        { min: 5, max: 20 },
      ),
    ).toEqual({ moduleCreditsMin: 20, moduleCreditsMax: null });
    expect(
      clampSearchCredits(
        {
          ...initialSearchFilters(),
          courseCreditsMin: 7,
          courseCreditsMax: 12,
        },
        "courses",
        { min: 5, max: 15 },
      ),
    ).toBeNull();
  });
});

describe("module version rows", () => {
  it("keeps one module row per group for a stated year or the report's Any rank", () => {
    const rows = moduleReport([
      module("newest", "StudyModule", "5", "5", [2026], 0, "newest-v2"),
      module("newest", "DegreeProgramme", "10", "10", [2024], 1, "newest-v1"),
      module("older-only", "GroupingModule", "20", "20", [2024], 0),
      module("period-free", "StudyModule", null, null, [2026]),
    ]);

    // The newest allowed version, in its own report position.
    expect(
      moduleIds(filterModules(rows, initialSearchFilters(), 2026)),
    ).toEqual(["newest", "period-free"]);
    expect(rows.results[0].module.source_version_id).toBe("newest-v2");

    // The older year keeps the older row with its own facts and adds the 2024-only module.
    const older = filterModules(rows, initialSearchFilters(), 2024);
    expect(moduleIds(older)).toEqual(["newest", "older-only"]);
    expect(older.results[0].module.source_version_id).toBe("newest-v1");
    expect(older.results[0].module.credits_min).toBe("10");
    expect(older.results[0].module.module_type).toBe("DegreeProgramme");

    // A type no row holds at the build year keeps none, and at 2024 it keeps the older row.
    const typed = filterModules(
      rows,
      { ...initialSearchFilters(), moduleType: "DegreeProgramme" },
      2026,
    );
    expect(
      typed.results.map((result) => result.module.source_version_id),
    ).toEqual([]);
    expect(
      moduleIds(
        filterModules(
          rows,
          { ...initialSearchFilters(), moduleType: "DegreeProgramme" },
          2024,
        ),
      ),
    ).toEqual(["newest"]);

    // Any keeps the row with the least report rank, which here matches its version order.
    expect(
      moduleIds(filterModules(rows, initialSearchFilters(), null)),
    ).toEqual(["newest", "older-only", "period-free"]);

    // Under Any a preferred row that fails Type or Credits never falls back to an older version.
    expect(
      moduleIds(
        filterModules(
          rows,
          { ...initialSearchFilters(), moduleType: "DegreeProgramme" },
          null,
        ),
      ),
    ).toEqual([]);
    expect(
      moduleIds(
        filterModules(
          rows,
          {
            ...initialSearchFilters(),
            moduleCreditsMin: 8,
            moduleCreditsMax: 12,
          },
          null,
        ),
      ),
    ).toEqual(["period-free"]);
    expect(
      moduleIds(
        filterModules(
          rows,
          { ...initialSearchFilters(), moduleType: "GroupingModule" },
          null,
        ),
      ),
    ).toEqual(["older-only"]);

    // The bounds follow the one selected version, not every version of the group.
    const versions = {
      side: "modules",
      report: moduleReport([
        module("newest", "StudyModule", "5", "5", [2026], 0, "newest-v2"),
        module("newest", "StudyModule", "10", "10", [2024], 1, "newest-v1"),
      ]),
    } as const;
    const sets = { completed: [], selected: [] };
    expect(
      searchCreditBounds(versions, initialSearchFilters(), sets, null, null),
    ).toEqual({ min: 5, max: 5 });
    expect(
      searchCreditBounds(versions, initialSearchFilters(), sets, null, 2024),
    ).toEqual({ min: 10, max: 10 });
  });

  it("keeps the row the report ranks first under Any", () => {
    const rows = moduleReport([
      module("current", "StudyModule", null, null, [2026], 0, "current-new", 1),
      module("current", "StudyModule", null, null, [2024], 1, "current-old", 0),
      module("tied", "StudyModule", null, null, [2026], 2, "tied-first", 0),
      module("tied", "StudyModule", null, null, [2024], 1, "tied-second", 0),
      module("other", "StudyModule", null, null, [2026], 0, "other-current", 0),
    ]);

    const any = filterModules(rows, initialSearchFilters(), null);
    expect(
      any.results.map((result) => [
        result.module.group_id,
        result.module.source_version_id,
      ]),
    ).toEqual([
      ["current", "current-old"],
      ["tied", "tied-first"],
      ["other", "other-current"],
    ]);
  });
});
