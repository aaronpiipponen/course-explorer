/** Rendered proofs of the Recommended modules list: its tabs, its rows and its narrowing. */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  CatalogueReport,
  CourseSummariesReport,
  ModuleSummary,
  StructureModule,
  StructureRule,
  StudyStructuresReport,
} from "../../api/types";
import { DiscoveryCacheContext } from "../../app/discoveryCacheContext";
import { DiscoveryReportCache } from "../../app/discoveryCache";
import { ReadCacheContext } from "../../app/readCacheContext";
import { READ_CACHE_CAPACITY, ReadCache } from "../../app/readCache";
import { StoreContext } from "../../state/context";
import { createBrowserStore, type BrowserStore } from "../../state/store";
import { uiText, type UiTextKey } from "../../shared/wording";
import { WebFeaturesContext } from "../../app/webFeaturesContext";
import { NoticeProvider } from "../../shared/NoticeProvider";
import { waitFor } from "../../test/waitFor";
import { DiscoverPane } from "./DiscoverPane";

vi.mock("../structure/structureStorage", () => ({
  readPersistedStructures: vi.fn(async () => ({})),
  writePersistedStructures: vi.fn(async () => undefined),
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const identity = "synthetic-dataset";

const FEATURES = {
  embeddings_enabled: true,
  inference_enabled: true,
  prerequisites_enabled: true,
  dataset_identity: identity,
  display_label: "example-uni",
  university_names: { en: "Example University", fi: "Esimerkkiyliopisto" },
  source_attribution: { en: "Source attribution", fi: "Lähdemerkintä" },
  assumed_course_credits: "5",
  instance_key: "test-site",
  study_plan_script: null,
  study_plan_formats: [],
};

const originalMedia = globalThis.matchMedia;

function moduleSummary(
  groupId: string,
  type: ModuleSummary["module_type"],
  code: string,
  name: string,
  credits: string | null = null,
): ModuleSummary {
  return {
    group_id: groupId,
    source_version_id: `${groupId}-v1`,
    module_type: type,
    code,
    name_fi: null,
    name_en: name,
    credits_min: credits,
    credits_max: credits,
  };
}

function catalogue(): CatalogueReport {
  return {
    dataset_identity: identity,
    courses: [],
    modules: [
      {
        group_id: "mod-programme",
        candidates: ["mod-programme-v1", "mod-programme-v2"].map((id) => ({
          source_version_id: id,
          module_type: "DegreeProgramme" as const,
          code: "DP1",
          name_fi: null,
          name_en: "Programme One",
          validity_start: null,
          validity_end: null,
          curriculum_periods: [],
          selected_by_policy: true,
        })),
      },
    ],
    filter_options: {
      academic_year_start: 2026,
      course_academic_years: [2026],
      module_academic_years: [2026],
      course_credits_min: "0",
      course_credits_max: "10",
      module_credits_min: null,
      module_credits_max: null,
      credit_filter_step: "1",
      module_types: ["DegreeProgramme", "StudyModule"],
    },
  };
}

function courseSummaries(): CourseSummariesReport {
  return {
    dataset_identity: identity,
    results: [
      {
        group_id: "course-c1",
        name_fi: null,
        name_en: "Course C1",
        code: "C1",
        credits_min: "5",
        credits_max: null,
        is_active: true,
        official_url: "https://example.invalid/c1",
      },
    ],
  };
}

const moduleRequest = {
  selected_courses: [],
  completed_courses: ["course-c1"],
  custom_courses: [],
  basis: "completed",
  display_language: "en",
  active_only: true,
} as const;

const recommendationsRequest = {
  selected_courses: [],
  completed_courses: ["course-c1"],
  custom_courses: [],
  basis: "completed",
  display_language: "en",
  active_only: true,
} as const;

function rule(
  nodeType: StructureRule["node_type"],
  position: number,
  extra: Partial<StructureRule> = {},
): StructureRule {
  return {
    node_type: nodeType,
    sibling_position: position,
    local_id: null,
    require_min: null,
    require_max: null,
    all_mandatory: null,
    credits_min: null,
    credits_max: null,
    count_min: null,
    count_max: null,
    referenced_group_id: null,
    children: [],
    course: null,
    module: null,
    unresolved: null,
    ...extra,
  };
}

// The programme's rule tree renders one nested module, so the open profile holds that group.
const heldModule: StructureModule = {
  module: moduleSummary("held-module", "StudyModule", "HELD", "Held module"),
  target_credits_min: null,
  target_credits_max: null,
  year_tag: null,
  rule: rule("CourseUnitRule", 0, { referenced_group_id: "course-a" }),
};

const programme: StructureModule = {
  module: moduleSummary(
    "programme-root",
    "DegreeProgramme",
    "DP1",
    "Programme",
  ),
  target_credits_min: null,
  target_credits_max: null,
  year_tag: null,
  rule: rule("CompositeRule", 0, {
    all_mandatory: true,
    children: [
      rule("ModuleRule", 0, {
        referenced_group_id: "held-module",
        module: heldModule,
      }),
    ],
  }),
};

const structureReport: StudyStructuresReport = {
  dataset_identity: identity,
  academic_year_start: 2026,
  roots: [programme],
  unavailable_root_group_ids: [],
  version_selection_required: [],
  member_group_ids: { "programme-root": [] },
};

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

describe("Recommended modules list", () => {
  let container: HTMLDivElement;
  let root: Root;
  let store: BrowserStore;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    globalThis.matchMedia = ((media: string) => ({
      matches: false,
      media,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    container = document.createElement("div");
    document.body.appendChild(container);
    store = createBrowserStore(localStorage);
    act(() =>
      store.updateCurrent((state) => ({
        ...state,
        language: "en",
        selectedCourseIds: ["course-c1"],
        completedCourseIds: ["course-c1"],
      })),
    );
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    globalThis.matchMedia = originalMedia;
    vi.unstubAllGlobals();
  });

  function render(
    cache: ReadCache,
    discoveryCache: DiscoveryReportCache,
  ): void {
    act(() =>
      root.render(
        createElement(
          StoreContext.Provider,
          { value: store },
          createElement(
            WebFeaturesContext.Provider,
            { value: FEATURES },
            createElement(
              ReadCacheContext.Provider,
              { value: cache },
              createElement(
                DiscoveryCacheContext.Provider,
                { value: discoveryCache },
                createElement(
                  NoticeProvider,
                  null,
                  createElement(DiscoverPane),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  function tabs(): HTMLButtonElement[] {
    return [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  }

  function tab(label: UiTextKey): HTMLButtonElement {
    const found = tabs().find(
      (element) => element.textContent === uiText("en", label),
    );
    if (!found) throw new Error(`The ${label} tab is missing`);
    return found;
  }

  function menuItem(label: string): HTMLElement | undefined {
    return [
      ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ].find((item) => item.textContent?.trim().startsWith(label));
  }

  function row(groupId: string): HTMLElement | undefined {
    return (
      container.querySelector<HTMLElement>(`[data-module-id="${groupId}"]`) ??
      undefined
    );
  }

  function heading(): string {
    return container.querySelector(".discover-tier")?.textContent ?? "";
  }

  /** The option button of one shared switch, found by the switch's accessible name. */
  function switchOption(group: string, option: string): HTMLButtonElement {
    const buttons = [
      ...container.querySelectorAll<HTMLButtonElement>(
        `[role="group"][aria-label="${group}"] button`,
      ),
    ];
    const found = buttons.find(
      (button) => button.textContent?.trim() === option,
    );
    if (!found) throw new Error(`The ${option} option of ${group} is missing`);
    return found;
  }

  it("opens the module list in the decided order and renders its rows", async () => {
    const requests: { path: string; body: unknown }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (path: string, init?: RequestInit) => {
        requests.push({ path, body: JSON.parse(String(init?.body)) });
        if (path !== "/api/recommended-modules")
          throw new Error(`Unexpected request ${path}`);
        return jsonResponse({
          dataset_identity: identity,
          display_language: "en",
          min_similarity: 0.3,
          results: [
            {
              module: moduleSummary(
                "mod-programme",
                "DegreeProgramme",
                "DP1",
                "Programme One",
                "60",
              ),
              relatedness: 88.5,
            },
            {
              module: moduleSummary(
                "mod-study",
                "StudyModule",
                "SM1",
                "Study Module One",
              ),
              relatedness: 64,
            },
          ],
        });
      }),
    );
    const cache = new ReadCache(identity, READ_CACHE_CAPACITY);
    cache.put(identity, JSON.stringify(["catalogue"]), catalogue());
    cache.put(
      identity,
      JSON.stringify(["course-summaries", ["course-c1"]]),
      courseSummaries(),
    );
    const discoveryCache = new DiscoveryReportCache(identity, localStorage);
    // The course list the pane opens on answers from the cache, so only the module read runs.
    discoveryCache.put(
      identity,
      JSON.stringify(["recommended", recommendationsRequest]),
      {
        dataset_identity: identity,
        similarity_results: [],
      },
    );

    render(cache, discoveryCache);
    await act(async () => {});
    expect(tabs().map((element) => element.textContent)).toEqual([
      uiText("en", "Recommended courses"),
      uiText("en", "Recommended modules"),
      uiText("en", "Next courses"),
    ]);
    expect(tab("Recommended courses").getAttribute("aria-selected")).toBe(
      "true",
    );

    act(() =>
      tab("Recommended modules").dispatchEvent(
        new MouseEvent("click", { bubbles: true }),
      ),
    );
    await waitFor(() =>
      expect(
        requests.filter(({ path }) => path === "/api/recommended-modules"),
      ).toHaveLength(1),
    );
    expect(requests.map(({ path }) => path)).not.toContain("/api/next-courses");
    expect(requests.map(({ path }) => path)).not.toContain(
      "/api/recommendations",
    );
    expect(requests[0]).toEqual({
      path: "/api/recommended-modules",
      body: { ...moduleRequest },
    });
    // The saved default is Study module. The study module is drawn and the programme is hidden.
    await waitFor(() => expect(row("mod-study")).toBeTruthy());
    expect(row("mod-programme")).toBeUndefined();
    act(() => switchOption(uiText("en", "Type"), uiText("en", "Any")).click());
    await act(async () => {});
    await waitFor(() => expect(row("mod-programme")).toBeTruthy());

    const programmeRow = row("mod-programme")!;
    expect(programmeRow.textContent).toContain(uiText("en", "programme"));
    expect(programmeRow.textContent).toContain("DP1");
    expect(programmeRow.textContent).toContain("60 cr");
    expect(
      programmeRow.querySelector(".discover-meter")?.getAttribute("aria-label"),
    ).toBe(`Similarity: ${uiText("en", "{value}%", { value: 89 })}`);
    expect(row("mod-study")?.textContent).toContain("SM1");

    // Selecting anywhere in the row opens the module menu with its courses entry.
    act(() =>
      programmeRow
        .querySelector("button.discover-result-row")!
        .dispatchEvent(new MouseEvent("click", { bubbles: true })),
    );
    await waitFor(() =>
      expect(menuItem(uiText("en", "Show courses"))).toBeDefined(),
    );

    // A module with several policy versions opens the version prompt, and Cancel returns the focus
    // to the row that opened the menu.
    act(() =>
      menuItem(uiText("en", "Add to Unplaced studies"))!.dispatchEvent(
        new MouseEvent("click", { bubbles: true }),
      ),
    );
    await waitFor(() =>
      expect(document.querySelectorAll(".module-version-option")).toHaveLength(
        2,
      ),
    );
    act(() =>
      document.querySelector<HTMLButtonElement>(".dialog-cancel")!.click(),
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(
        row("mod-programme")!.querySelector("button.discover-result-row"),
      ),
    );
  });

  it("narrows the module list by type and leaves out the structure's modules", async () => {
    let structureAnswer: StudyStructuresReport = structureReport;
    const requests: { path: string; body: unknown }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (path: string, init?: RequestInit) => {
        requests.push({ path, body: JSON.parse(String(init?.body)) });
        if (path !== "/api/study-structure")
          throw new Error(`Unexpected request ${path}`);
        return jsonResponse(structureAnswer);
      }),
    );
    store = createBrowserStore(localStorage);
    act(() =>
      store.updateCurrent((state) => ({
        ...state,
        language: "en",
        selectedCourseIds: ["course-c1"],
        completedCourseIds: ["course-c1"],
        structure: {
          ...state.structure,
          programmeGroupIds: ["programme-root"],
        },
        discover: {
          ...state.discover,
          list: "recommended_modules",
          moduleType: null,
        },
      })),
    );
    const cache = new ReadCache(identity, READ_CACHE_CAPACITY);
    cache.put(identity, JSON.stringify(["catalogue"]), catalogue());
    cache.put(
      identity,
      JSON.stringify(["course-summaries", ["course-c1"]]),
      courseSummaries(),
    );
    const discoveryCache = new DiscoveryReportCache(identity, localStorage);
    discoveryCache.put(
      identity,
      JSON.stringify(["recommended_modules", moduleRequest]),
      {
        dataset_identity: identity,
        display_language: "en",
        min_similarity: 0.3,
        results: [
          {
            module: moduleSummary(
              "held-module",
              "StudyModule",
              "HELD",
              "Held module",
            ),
            relatedness: 91,
          },
          {
            module: moduleSummary(
              "mod-programme",
              "DegreeProgramme",
              "DP1",
              "Programme One",
              "60",
            ),
            relatedness: 72,
          },
        ],
      },
    );

    render(cache, discoveryCache);
    await waitFor(() => expect(row("mod-programme")).toBeTruthy());
    expect(
      requests.filter(({ path }) => path === "/api/study-structure"),
    ).toHaveLength(1);
    // The nested module the structure holds is left out, and the heading counts the drawn rows.
    expect(row("held-module")).toBeUndefined();
    expect(heading()).toContain(
      uiText("en", "recommended modules · {count}", { count: 1 }),
    );

    // The report's only study module is the held one, so this choice leaves no row and shows
    // the module empty text.
    act(() =>
      switchOption(uiText("en", "Type"), uiText("en", "Module")).click(),
    );
    await waitFor(() => expect(row("mod-programme")).toBeUndefined());
    await waitFor(() =>
      expect(container.querySelector(".discover-empty")?.textContent).toContain(
        uiText(
          "en",
          "The closest modules are already in your structure of studies.",
        ),
      ),
    );

    act(() =>
      switchOption(uiText("en", "Type"), uiText("en", "Programme")).click(),
    );
    await waitFor(() => expect(row("mod-programme")).toBeTruthy());
    expect(row("held-module")).toBeUndefined();
    expect(heading()).toContain(
      uiText("en", "recommended modules · {count}", { count: 1 }),
    );
    const open = (groupId: string) =>
      act(() =>
        row(groupId)!
          .querySelector("button.discover-result-row")!
          .dispatchEvent(new MouseEvent("click", { bubbles: true })),
      );
    open("mod-programme");
    await waitFor(() =>
      expect(menuItem(uiText("en", "Add as a programme"))).toBeDefined(),
    );

    // While a programme of the structure waits for a version choice, the menu offers no structure
    // action.
    act(() => root.unmount());
    root = createRoot(container);
    structureAnswer = {
      ...structureReport,
      roots: [],
      version_selection_required: ["programme-root"],
      member_group_ids: {},
    };
    const waitingCache = new ReadCache(identity, READ_CACHE_CAPACITY);
    waitingCache.put(identity, JSON.stringify(["catalogue"]), catalogue());
    waitingCache.put(
      identity,
      JSON.stringify(["course-summaries", ["course-c1"]]),
      courseSummaries(),
    );
    render(waitingCache, discoveryCache);
    await waitFor(() => expect(row("mod-programme")).toBeTruthy());
    open("mod-programme");
    await waitFor(() =>
      expect(menuItem(uiText("en", "Show courses"))).toBeDefined(),
    );
    expect(menuItem(uiText("en", "Add as a programme"))).toBeUndefined();

    // An empty report names Active only and never Type.
    act(() => root.unmount());
    root = createRoot(container);
    discoveryCache.put(
      identity,
      JSON.stringify(["recommended_modules", moduleRequest]),
      {
        dataset_identity: identity,
        display_language: "en",
        min_similarity: 0.3,
        results: [],
      },
    );
    render(cache, discoveryCache);
    await waitFor(() =>
      expect(container.querySelector(".discover-empty")?.textContent).toBe(
        uiText(
          "en",
          "Nothing matches these settings. Consider changing {filters}.",
          { filters: uiText("en", "Active only") },
        ),
      ),
    );
  });
});
