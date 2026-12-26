/** Rendered proof that the search results present the showing side's report. */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type {
  CourseSummary,
  ModuleSearchReport,
  UnifiedCourseSearchResult,
  UnifiedSearchReport,
} from "../../api/types";
import { READ_CACHE_CAPACITY, ReadCache } from "../../app/readCache";
import { ReadCacheContext } from "../../app/readCacheContext";
import { WebFeaturesContext } from "../../app/webFeaturesContext";
import { NoticeProvider } from "../../shared/NoticeProvider";
import { uiText } from "../../shared/wording";
import { StoreContext } from "../../state/context";
import { createBrowserStore, type BrowserStore } from "../../state/store";
import { SearchResults } from "./SearchResults";
import { waitFor } from "../../test/waitFor";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const identity = "synthetic-dataset";

const course: CourseSummary = {
  group_id: "course-lexical",
  name_fi: null,
  name_en: "Lexical course",
  code: "LEX-101",
  credits_min: "5",
  credits_max: null,
  is_active: true,
  official_url: "https://example.invalid/lex",
};

const result: UnifiedCourseSearchResult = {
  course,
  match_sources: ["substring"],
  fuzzy_score: null,
  semantic_score: null,
  academic_year_starts: [],
};

const report: UnifiedSearchReport = {
  dataset_identity: identity,
  display_language: "en",
  semantic_min_score: 0.5,
  fuzzy_min_score: 0.7,
  include_inactive: true,
  semantic_available: false,
  tier_priority: ["exact_code", "substring", "fuzzy_name", "semantic"],
  results: [result],
};

const moduleReport: ModuleSearchReport = {
  dataset_identity: identity,
  display_language: "en",
  semantic_min_score: 0.35,
  fuzzy_min_score: 0.7,
  semantic_available: true,
  tier_priority: ["exact_code", "substring", "fuzzy_name", "semantic"],
  results: [
    {
      module: {
        group_id: "group-programme",
        source_version_id: "programme-v1",
        module_type: "DegreeProgramme",
        code: "DEMO.PROG",
        name_fi: null,
        name_en: "Fictional Relay Studies Programme",
        credits_min: "180",
        credits_max: null,
      },
      match_sources: ["exact_code", "substring"],
      fuzzy_score: null,
      semantic_score: null,
      academic_year_starts: [2025, 2026],
      version_rank: 0,
      any_year_rank: 0,
    },
    {
      module: {
        group_id: "group-lab",
        source_version_id: "lab-v1",
        module_type: "StudyModule",
        code: "DEMO.LAB",
        name_fi: null,
        name_en: "Fictional Relay Laboratory Module",
        credits_min: null,
        credits_max: null,
      },
      match_sources: ["exact_code"],
      fuzzy_score: null,
      semantic_score: null,
      academic_year_starts: [2026],
      version_rank: 0,
      any_year_rank: 0,
    },
    {
      module: {
        group_id: "group-signals",
        source_version_id: "signals-v1",
        module_type: "StudyModule",
        code: "DEMO.SIG",
        name_fi: null,
        name_en: "Signal Studies",
        credits_min: null,
        credits_max: null,
      },
      match_sources: ["semantic"],
      fuzzy_score: null,
      semantic_score: 0.42,
      academic_year_starts: [2026],
      version_rank: 0,
      any_year_rank: 0,
    },
  ],
};

/** jsdom measures no layout, so the virtual tiers need a viewport and a no-op observer. */
function stubLayout(): void {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

const originalMedia = globalThis.matchMedia;
const originalObserver = globalThis.ResizeObserver;

function restore(target: object, name: string, value: unknown) {
  if (value === undefined) Reflect.deleteProperty(target, name);
  else Reflect.set(target, name, value);
}

describe("Search results", () => {
  let container: HTMLDivElement;
  let root: Root;
  let store: BrowserStore;
  let cache: ReadCache;
  let scroller: HTMLDivElement;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    container = document.createElement("div");
    document.body.appendChild(container);
    store = createBrowserStore(localStorage);
    cache = new ReadCache(identity, READ_CACHE_CAPACITY);
    // jsdom has no media queries, and the module row reads the phone breakpoint.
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
    stubLayout();
    scroller = document.createElement("div");
    scroller.getBoundingClientRect = () =>
      ({
        width: 800,
        height: 900,
        top: 0,
        left: 0,
        right: 800,
        bottom: 900,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
    // The virtualizer reads the client box, which jsdom leaves at zero.
    Object.defineProperty(scroller, "clientWidth", { value: 800 });
    Object.defineProperty(scroller, "clientHeight", { value: 900 });
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    restore(globalThis, "matchMedia", originalMedia);
    restore(globalThis, "ResizeObserver", originalObserver);
  });

  function features(embeddingsEnabled: boolean) {
    return {
      embeddings_enabled: embeddingsEnabled,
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
  }

  function render(
    sideReport:
      | { side: "courses"; report: UnifiedSearchReport }
      | { side: "modules"; report: ModuleSearchReport }
      | null,
    embeddingsEnabled: boolean,
    scrollElement: HTMLElement | null,
    answer: typeof sideReport = sideReport,
  ): void {
    const results = createElement(SearchResults, {
      report: sideReport,
      answer,
      loading: false,
      scrollElement,
      narrowing: [],
      onModuleMenuOpen: () => {},
    });
    const content =
      scrollElement === null
        ? results
        : createElement(ReadCacheContext.Provider, { value: cache }, results);
    act(() =>
      root.render(
        createElement(
          StoreContext.Provider,
          { value: store },
          createElement(
            WebFeaturesContext.Provider,
            { value: features(embeddingsEnabled) },
            createElement(NoticeProvider, null, content),
          ),
        ),
      ),
    );
  }

  it("shows the semantic fallback notice only on a site that serves semantic matching", () => {
    render({ side: "courses", report }, true, null);
    const notice = container.querySelector<HTMLElement>('[role="status"]');
    const framing = container.querySelector<HTMLElement>(".head");
    expect(notice).toBeTruthy();
    expect(framing).toBeTruthy();
    // The fallback is the first child of the result section.
    expect(container.querySelector(".search-results")?.firstElementChild).toBe(
      notice,
    );
    expect(framing?.querySelector("b")?.textContent).toBe("1");

    render({ side: "courses", report }, false, null);
    expect(container.querySelector('[role="status"]')).toBeNull();
    expect(container.querySelector(".head b")?.textContent).toBe("1");
  });

  it("renders module tiers with the type, code, name and match marks", async () => {
    render({ side: "modules", report: moduleReport }, true, scroller);
    const head = container.querySelector<HTMLElement>(".head");
    expect(head?.querySelector("b")?.textContent).toBe("3");
    expect(head?.textContent).toContain(uiText("en", "modules and programmes"));
    expect(
      [...container.querySelectorAll(".tier")].map((tier) =>
        tier.textContent?.trim(),
      ),
    ).toEqual([
      `// ${uiText("en", "Exact code")}`,
      `// ${uiText("en", "Semantic")}`,
    ]);
    await waitFor(() =>
      expect(container.querySelectorAll("[data-module-id]")).toHaveLength(3),
    );
    const rows = [
      ...container.querySelectorAll<HTMLElement>("[data-module-id]"),
    ];
    expect(rows[0].textContent).toContain(uiText("en", "programme"));
    expect(rows[0].textContent).toContain("DEMO.PROG");
    expect(rows[0].textContent).toContain("Fictional Relay Studies Programme");
    expect(rows[0].textContent).toContain(uiText("en", "Exact code"));
    expect(rows[0].textContent).toContain(uiText("en", "Substring"));
    expect(rows[1].textContent).toContain(uiText("en", "module"));
    expect(rows[1].textContent).toContain("DEMO.LAB");
    expect(rows[2].textContent).toContain(uiText("en", "Semantic"));

    // A focused row that a later filter removes leaves the remaining rows on screen.
    const secondRow = rows[1].querySelector<HTMLElement>("button");
    if (!secondRow) throw new Error("The second row control is missing");
    act(() => secondRow.focus());
    render(
      {
        side: "modules",
        report: {
          ...moduleReport,
          results: moduleReport.results.filter(
            (result) => result.module.code !== "DEMO.LAB",
          ),
        },
      },
      true,
      scroller,
      { side: "modules", report: moduleReport },
    );
    await waitFor(() =>
      expect(container.querySelectorAll("[data-module-id]")).toHaveLength(2),
    );
    expect(
      [...container.querySelectorAll("[data-module-id]")].map((row) =>
        row.getAttribute("data-module-id"),
      ),
    ).toEqual(["group-programme", "group-signals"]);
  });
});
