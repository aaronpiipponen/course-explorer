/** Rendered proofs of a module row's member list and its Similar courses and What this opens Discover actions. */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  CourseSummary,
  ModuleSearchResult,
  StructureModule,
  StructureRule,
  StudyStructuresReport,
} from "../../api/types";
import { READ_CACHE_CAPACITY, ReadCache } from "../../app/readCache";
import { ReadCacheContext } from "../../app/readCacheContext";
import { getActiveTab, setActiveTab } from "../../app/sessionTab";
import { WebFeaturesContext } from "../../app/webFeaturesContext";
import { NoticeProvider } from "../../shared/NoticeProvider";
import { NoticeStack } from "../../shared/NoticeStack";
import { uiText } from "../../shared/wording";
import { StoreContext } from "../../state/context";
import { createBrowserStore, type BrowserStore } from "../../state/store";
import { ModuleResultRow } from "./ModuleResultRow";
import { waitFor } from "../../test/waitFor";

vi.mock("../structure/structureStorage", () => ({
  readPersistedStructures: vi.fn(async () => ({})),
  writePersistedStructures: vi.fn(async () => undefined),
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const identity = "synthetic-dataset";

const FEATURES = {
  embeddings_enabled: false,
  inference_enabled: false,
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

function courseSummary(id: string): CourseSummary {
  return {
    group_id: id,
    name_fi: null,
    name_en: `Course ${id}`,
    code: id.toUpperCase(),
    credits_min: "5",
    credits_max: null,
    is_active: true,
    official_url: `https://example.invalid/${id}`,
  };
}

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

// The nested module holds course-b, which the rule walk reaches before the direct course-a.
// The report's own member identity order is the sorted course-a, course-b.
const nestedModule: StructureModule = {
  module: {
    group_id: "nested-module",
    source_version_id: "nested-v1",
    module_type: "StudyModule",
    code: "NESTED",
    name_fi: null,
    name_en: "Nested module",
    credits_min: null,
    credits_max: null,
  },
  target_credits_min: null,
  target_credits_max: null,
  year_tag: null,
  rule: rule("CourseUnitRule", 0, {
    referenced_group_id: "course-b",
    course: courseSummary("course-b"),
  }),
};

const root: StructureModule = {
  module: {
    group_id: "module-root",
    source_version_id: "root-v1",
    module_type: "StudyModule",
    code: "DEMO.ROOT",
    name_fi: null,
    name_en: "Root module",
    credits_min: null,
    credits_max: null,
  },
  target_credits_min: null,
  target_credits_max: null,
  year_tag: null,
  rule: rule("CompositeRule", 0, {
    all_mandatory: true,
    children: [
      rule("ModuleRule", 0, {
        referenced_group_id: "nested-module",
        module: nestedModule,
      }),
      rule("CourseUnitRule", 1, {
        referenced_group_id: "course-a",
        course: courseSummary("course-a"),
      }),
    ],
  }),
};

const servedReport: StudyStructuresReport = {
  dataset_identity: identity,
  academic_year_start: 2026,
  roots: [root],
  unavailable_root_group_ids: [],
  version_selection_required: [],
  member_group_ids: { "module-root": ["course-a", "course-b"] },
};

const result: ModuleSearchResult = {
  module: {
    group_id: "module-root",
    source_version_id: "root-v1",
    module_type: "StudyModule",
    code: "DEMO.ROOT",
    name_fi: null,
    name_en: "Root module",
    credits_min: null,
    credits_max: null,
  },
  match_sources: ["exact_code"],
  fuzzy_score: null,
  semantic_score: null,
  academic_year_starts: [2026],
  version_rank: 0,
  any_year_rank: 0,
};

const originalMedia = globalThis.matchMedia;

describe("module row member list", () => {
  let container: HTMLDivElement;
  let rootElement: Root;
  let store: BrowserStore;
  let cache: ReadCache;

  beforeEach(() => {
    // jsdom has no media queries, and the row and its menu read the phone breakpoint and motion.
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
    localStorage.clear();
    sessionStorage.clear();
    setActiveTab("search");
    container = document.createElement("div");
    document.body.appendChild(container);
    store = createBrowserStore(localStorage);
    cache = new ReadCache(identity, READ_CACHE_CAPACITY);
    rootElement = createRoot(container);
  });

  afterEach(() => {
    act(() => rootElement.unmount());
    container.remove();
    globalThis.matchMedia = originalMedia;
    vi.unstubAllGlobals();
  });

  function menuItem(label: string): HTMLElement | undefined {
    return [
      ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ].find((item) => item.textContent?.trim().startsWith(label));
  }

  function renderRow(features: typeof FEATURES): void {
    act(() =>
      rootElement.render(
        createElement(
          StoreContext.Provider,
          { value: store },
          createElement(
            ReadCacheContext.Provider,
            { value: cache },
            createElement(
              WebFeaturesContext.Provider,
              { value: features },
              createElement(
                NoticeProvider,
                null,
                createElement(ModuleResultRow, {
                  result,
                  isFirst: true,
                  isLast: true,
                  onInteractionChange: () => {},
                  onMenuOpen: () => {},
                }),
                createElement(NoticeStack, { tab: "discover" }),
              ),
            ),
          ),
        ),
      ),
    );
  }

  function moduleTrigger(): HTMLButtonElement {
    const trigger =
      container.querySelector<HTMLButtonElement>("button.module-card");
    if (!trigger) throw new Error("The module row trigger is missing");
    return trigger;
  }

  it("opens Discover on the module's members from its menu", async () => {
    const paths: string[] = [];
    let respond: (() => void) | null = null;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const path = String(input);
        paths.push(path);
        if (path !== "/api/study-structure")
          throw new Error(`Unexpected request ${path}`);
        return new Promise<Response>((resolve) => {
          respond = () =>
            resolve(
              new Response(JSON.stringify(servedReport), {
                status: 200,
                headers: { "content-type": "application/json" },
              }),
            );
        });
      }),
    );
    renderRow({ ...FEATURES, embeddings_enabled: true });
    act(() => moduleTrigger().click());
    await waitFor(() => expect(paths).toEqual(["/api/study-structure"]));
    expect(
      menuItem(uiText("en", "Similar courses"))?.getAttribute("aria-disabled"),
    ).toBe("true");
    expect(
      menuItem(uiText("en", "What this opens"))?.getAttribute("aria-disabled"),
    ).toBe("true");

    await act(async () => {
      if (!respond) throw new Error("The structure read has not started");
      respond();
    });
    await waitFor(() =>
      expect(
        menuItem(uiText("en", "Similar courses"))?.getAttribute(
          "aria-disabled",
        ),
      ).not.toBe("true"),
    );

    const clickItem = async (label: string): Promise<void> => {
      const item = menuItem(label);
      if (!item) throw new Error(`The ${label} item is missing`);
      await act(async () => {
        item.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
      await waitFor(() => expect(getActiveTab()).toBe("discover"));
    };
    const discover = () =>
      store.getSnapshot().profiles[store.getSnapshot().currentProfileId].state
        .discover;

    await clickItem(uiText("en", "Similar courses"));
    expect(discover().basis).toBe("custom");
    expect(discover().customCourseIds).toEqual(["course-a", "course-b"]);
    expect(discover().list).toBe("recommended");
    expect(container.querySelector(".toast")?.textContent).toContain(
      uiText("en", "Custom basis: {basis}", { basis: "DEMO.ROOT" }),
    );

    // The action closed the menu, so the next one starts from a fresh opening.
    act(() => moduleTrigger().click());
    await clickItem(uiText("en", "What this opens"));
    expect(discover().list).toBe("next");
    expect(discover().mode).toBe("at_least_one");
    expect(discover().customCourseIds).toEqual(["course-a", "course-b"]);

    // A site without the embedding features keeps What this opens and hides Similar courses.
    renderRow({ ...FEATURES, embeddings_enabled: false });
    act(() => moduleTrigger().click());
    expect(menuItem(uiText("en", "Similar courses"))).toBeUndefined();
    expect(menuItem(uiText("en", "What this opens"))).toBeDefined();
  });

  it("opens the module menu with the member courses the structure report names", async () => {
    const paths: string[] = [];
    let respond: (() => void) | null = null;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const path = String(input);
        paths.push(path);
        if (path !== "/api/study-structure")
          throw new Error(`Unexpected request ${path}`);
        return new Promise<Response>((resolve) => {
          respond = () =>
            resolve(
              new Response(JSON.stringify(servedReport), {
                status: 200,
                headers: { "content-type": "application/json" },
              }),
            );
        });
      }),
    );
    const onMenuOpen = vi.fn();
    act(() =>
      rootElement.render(
        createElement(
          StoreContext.Provider,
          { value: store },
          createElement(
            ReadCacheContext.Provider,
            { value: cache },
            createElement(
              WebFeaturesContext.Provider,
              { value: FEATURES },
              createElement(
                NoticeProvider,
                null,
                createElement(ModuleResultRow, {
                  result,
                  isFirst: true,
                  isLast: true,
                  onInteractionChange: () => {},
                  onMenuOpen,
                }),
              ),
            ),
          ),
        ),
      ),
    );

    // Nothing is read before the menu opens.
    expect(paths).toEqual([]);
    expect(onMenuOpen).not.toHaveBeenCalled();

    const trigger =
      container.querySelector<HTMLButtonElement>("button.module-card");
    if (!trigger) throw new Error("The module row trigger is missing");
    act(() => trigger.click());
    await waitFor(() => expect(paths).toEqual(["/api/study-structure"]));
    expect(onMenuOpen).toHaveBeenCalledTimes(1);
    expect(
      menuItem(uiText("en", "Show courses"))?.getAttribute("aria-disabled"),
    ).toBe("true");

    await act(async () => {
      if (!respond) throw new Error("The structure read has not started");
      respond();
    });
    await waitFor(() =>
      expect(
        menuItem(uiText("en", "Show courses"))?.getAttribute("aria-disabled"),
      ).not.toBe("true"),
    );

    const show = menuItem(uiText("en", "Show courses"));
    if (!show) throw new Error("The show-courses item is missing");
    act(() => show.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    await waitFor(() =>
      expect(document.body.textContent).toContain(
        uiText("en", "total · {count} courses", { count: 2 }),
      ),
    );
    const rows = [
      ...document.querySelectorAll<HTMLElement>(
        ".discover-basis-list .course-list-row",
      ),
    ];
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain("COURSE-A");
    expect(rows[1].textContent).toContain("COURSE-B");
  });
});
