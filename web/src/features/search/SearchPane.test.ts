/** Rendered proof that Search keeps one report per side, reads only the submitting side and
    narrows the held report by its stored filters. */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  CourseSummary,
  ModuleSearchRequest,
  ModuleSearchReport,
  PrerequisitesCoveredRequest,
  SearchRequest,
  UnifiedSearchReport,
} from "../../api/types";
import { READ_CACHE_CAPACITY, ReadCache } from "../../app/readCache";
import { ReadCacheContext } from "../../app/readCacheContext";
import { WebFeaturesContext } from "../../app/webFeaturesContext";
import { NoticeProvider } from "../../shared/NoticeProvider";
import { uiText } from "../../shared/wording";
import { StoreContext } from "../../state/context";
import { createBrowserStore, type BrowserStore } from "../../state/store";
import { SearchPane } from "./SearchPane";
import { SearchSessionProvider } from "./SearchSession";
import { waitFor } from "../../test/waitFor";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const identity = "synthetic-dataset";
const query = "synthetic topic";

function json(payload: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => payload,
  } as unknown as Response;
}

function course(id: string): CourseSummary {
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

function report(
  request: SearchRequest,
  identifiers: string[],
): UnifiedSearchReport {
  return {
    dataset_identity: identity,
    display_language: request.display_language,
    semantic_min_score: 0.5,
    fuzzy_min_score: 0.7,
    include_inactive: request.include_inactive,
    semantic_available: true,
    tier_priority: ["exact_code", "substring", "fuzzy_name", "semantic"],
    results: identifiers.map((id) => ({
      course: course(id),
      match_sources: ["substring"],
      fuzzy_score: null,
      semantic_score: null,
      academic_year_starts: [],
    })),
  };
}

function moduleReport(request: ModuleSearchRequest): ModuleSearchReport {
  return {
    dataset_identity: identity,
    display_language: request.display_language,
    semantic_min_score: 0.35,
    fuzzy_min_score: 0.7,
    semantic_available: true,
    tier_priority: ["exact_code", "substring", "fuzzy_name", "semantic"],
    results: ["DEMO.PROG", "DEMO.LAB"].map((code) => ({
      module: {
        group_id: code.toLowerCase(),
        source_version_id: `${code}-v1`,
        module_type: "StudyModule" as const,
        code,
        name_fi: null,
        name_en: `${code} module`,
        credits_min: null,
        credits_max: null,
      },
      match_sources: ["exact_code" as const],
      fuzzy_score: null,
      semantic_score: null,
      academic_year_starts: [2026],
      version_rank: 0,
      any_year_rank: 0,
    })),
  };
}

function catalogueReport() {
  return {
    dataset_identity: identity,
    courses: [],
    modules: [],
    filter_options: {
      academic_year_start: 2026,
      course_academic_years: [2025, 2026],
      module_academic_years: [2025, 2026],
      course_credits_min: "0",
      course_credits_max: "30",
      module_credits_min: "0",
      module_credits_max: "60",
      credit_filter_step: "0.5",
      module_types: ["DegreeProgramme", "StudyModule", "GroupingModule"],
    },
  };
}

describe("Search submitted re-read", () => {
  let container: HTMLDivElement;
  let root: Root;
  let store: BrowserStore;
  const requests: { path: string; body: unknown }[] = [];
  const originalMedia = globalThis.matchMedia;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    requests.length = 0;
    container = document.createElement("div");
    document.body.appendChild(container);
    store = createBrowserStore(localStorage);
    // jsdom has no media queries. The desktop width keeps the field and filter button inline.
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
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    globalThis.matchMedia = originalMedia;
    vi.unstubAllGlobals();
  });

  function renderPane(): void {
    const cache = new ReadCache(identity, READ_CACHE_CAPACITY);
    act(() =>
      root.render(
        createElement(
          StoreContext.Provider,
          { value: store },
          createElement(
            ReadCacheContext.Provider,
            { value: cache },
            createElement(
              WebFeaturesContext.Provider,
              {
                value: {
                  embeddings_enabled: true,
                  inference_enabled: true,
                  prerequisites_enabled: true,
                  dataset_identity: identity,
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
              createElement(NoticeProvider, {
                children: createElement(SearchSessionProvider, {
                  children: createElement(SearchPane),
                }),
              }),
            ),
          ),
        ),
      ),
    );
  }

  function typeQuery(value: string): void {
    const field = container.querySelector<HTMLTextAreaElement>("textarea");
    if (!field) throw new Error("The search field is missing");
    const setter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    )?.set;
    setter?.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function submit(): void {
    const form = container.querySelector("form.search-bar");
    if (!form) throw new Error("The search form is missing");
    form.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    );
  }

  function button(label: string): HTMLButtonElement {
    const found = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ].find((element) => element.textContent?.trim() === label);
    if (!found) throw new Error(`The ${label} control is missing`);
    return found;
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

  function searchPaths(): string[] {
    return requests
      .map((request) => request.path)
      .filter(
        (path) => path === "/api/search" || path === "/api/module-search",
      );
  }

  function searchesSent(): number {
    return requests.filter((request) => request.path === "/api/search").length;
  }

  it("re-reads the submitted search under the changed activity scope", async () => {
    const fetchFixture = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const path = String(input);
      if (path === "/api/catalogue/filters") {
        const report = catalogueReport();
        return json({
          filter_options: report.filter_options,
          dataset_identity: report.dataset_identity,
        });
      }
      if (path === "/api/catalogue") return json(catalogueReport());
      if (path !== "/api/search")
        throw new Error(`Unexpected request ${String(input)}`);
      const request = JSON.parse(String(init?.body)) as SearchRequest;
      requests.push({ path, body: request });
      const payload = report(
        request,
        request.include_inactive
          ? ["course-one", "course-two"]
          : ["course-one"],
      );
      return json(payload);
    };
    vi.stubGlobal("fetch", fetchFixture);

    renderPane();

    act(() => typeQuery(query));
    expect(requests).toHaveLength(0);
    expect(container.querySelector(".head")).toBeNull();

    act(() => submit());
    await waitFor(() =>
      expect(container.querySelector(".head b")?.textContent).toBe("1"),
    );
    expect(requests).toHaveLength(1);
    expect(requests[0].body).toBeTruthy();
    expect((requests[0].body as SearchRequest).query).toBe(query);
    expect((requests[0].body as SearchRequest).include_inactive).toBe(false);

    // Editing the field is not a submission, so it sends no read.
    act(() => typeQuery(`${query} edited`));
    expect(requests).toHaveLength(1);

    act(() => button(uiText("en", "Filters")).click());
    const activity = button(uiText("en", "Active only"));
    act(() => activity.click());
    await waitFor(() =>
      expect(container.querySelector(".head b")?.textContent).toBe("2"),
    );

    expect(searchesSent()).toBe(2);
    const sent = requests.filter((request) => request.path === "/api/search");
    expect((sent[1].body as SearchRequest).query).toBe(query);
    expect((sent[1].body as SearchRequest).include_inactive).toBe(true);
    expect(container.querySelector(".head b")?.textContent).toBe("2");
  });

  it("keeps a report on each side and runs only the submitting side", async () => {
    const fetchFixture = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const path = String(input);
      const body = JSON.parse(String(init?.body));
      requests.push({ path, body });
      if (path === "/api/catalogue/filters") {
        const report = catalogueReport();
        return json({
          filter_options: report.filter_options,
          dataset_identity: report.dataset_identity,
        });
      }
      if (path === "/api/catalogue") return json(catalogueReport());
      if (path === "/api/search")
        return json(report(body as SearchRequest, ["course-one"]));
      if (path === "/api/module-search")
        return json(moduleReport(body as ModuleSearchRequest));
      throw new Error(`Unexpected request ${path}`);
    };
    vi.stubGlobal("fetch", fetchFixture);

    renderPane();
    const courses = button(uiText("en", "Courses"));
    const modules = button(uiText("en", "Modules and programmes"));
    expect(courses.getAttribute("aria-pressed")).toBe("true");

    act(() => typeQuery("DEMO"));
    act(() => submit());
    await waitFor(() =>
      expect(container.querySelector(".head b")?.textContent).toBe("1"),
    );
    expect(searchPaths()).toEqual(["/api/search"]);

    // The shared query survives the flip, and the flip sends no search request.
    act(() => modules.click());
    expect(searchPaths()).toHaveLength(1);
    expect(container.querySelector("textarea")?.value).toBe("DEMO");
    expect(container.querySelector(".head")).toBeNull();

    act(() => submit());
    await waitFor(() =>
      expect(container.querySelector(".head b")?.textContent).toBe("2"),
    );
    expect(searchPaths()).toEqual(["/api/search", "/api/module-search"]);
    const moduleRequest = requests.find(
      (request) => request.path === "/api/module-search",
    )?.body as ModuleSearchRequest;
    expect(moduleRequest.query).toBe("DEMO");
    expect(moduleRequest.display_language).toBe("en");
    expect(moduleRequest.include_inactive).toBe(false);

    // The entrance ends with the results animation, and each side keeps its held report across
    // the switch, which plays no entrance again.
    const entering = () => container.querySelector("[data-entering]");
    expect(entering()).not.toBeNull();
    const results = container.querySelector(".search-results");
    if (!results) throw new Error("The search results are missing");
    const animationEnd = new Event("webkitAnimationEnd", { bubbles: true });
    Object.defineProperty(animationEnd, "animationName", {
      value: "search-results-in",
    });
    act(() => results.dispatchEvent(animationEnd));
    expect(entering()).toBeNull();
    act(() => courses.click());
    expect(entering()).toBeNull();
    expect(container.querySelector(".head b")?.textContent).toBe("1");
    act(() => modules.click());
    expect(container.querySelector(".head b")?.textContent).toBe("2");
    expect(searchPaths()).toHaveLength(2);

    const stored =
      store.getSnapshot().profiles[store.getSnapshot().currentProfileId].state;
    expect(stored.search.side).toBe("modules");
    // The modules side opens catalogue-backed filters with its own activity scope.
    act(() => button(uiText("en", "Filters")).click());
    await waitFor(() =>
      expect(
        container.querySelector(".filter-panel .filter-select"),
      ).toBeTruthy(),
    );
    expect(
      requests.some((request) => request.path === "/api/catalogue/filters"),
    ).toBe(true);
    const labels = [
      ...container.querySelectorAll(
        ".filter-panel label, .filter-panel .filter-select-label",
      ),
    ].map((element) => element.textContent?.trim());
    expect(labels).toContain(uiText("en", "Type"));
    expect(labels).toContain(uiText("en", "Academic year"));
    expect(
      container.querySelector(
        '[role="group"][aria-label="' + uiText("en", "Credits") + '"]',
      ),
    ).toBeTruthy();
    expect(
      [...container.querySelectorAll("button")].some(
        (element) =>
          element.textContent?.trim() === uiText("en", "Active only"),
      ),
    ).toBe(true);
    // A changed activity scope reads the modules side again with its own flag.
    act(() => button(uiText("en", "Active only")).click());
    await waitFor(() =>
      expect(
        requests
          .filter((request) => request.path === "/api/module-search")
          .map(
            (request) => (request.body as ModuleSearchRequest).include_inactive,
          ),
      ).toEqual([false, true]),
    );
  });

  it("applies the filter panel to the held report and reads the coverage answer", async () => {
    act(() =>
      store.updateCurrent((state) => ({
        ...state,
        selectedCourseIds: ["course-one"],
        completedCourseIds: ["course-one"],
      })),
    );
    act(() =>
      store.updateCurrent((state) => ({
        ...state,
        search: {
          ...state.search,
          filters: {
            ...state.search.filters,
            courseCreditsMin: 2,
            courseCreditsMax: 25,
          },
        },
      })),
    );
    const fetchFixture = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const path = String(input);
      const body = JSON.parse(String(init?.body));
      requests.push({ path, body });
      if (path === "/api/catalogue/filters") {
        const report = catalogueReport();
        return json({
          filter_options: report.filter_options,
          dataset_identity: report.dataset_identity,
        });
      }
      if (path === "/api/catalogue") return json(catalogueReport());
      if (path === "/api/search")
        return json(
          report(body as SearchRequest, [
            "course-one",
            "course-two",
            "course-three",
          ]),
        );
      if (path === "/api/prerequisites-covered")
        return json({ dataset_identity: identity, group_ids: ["course-two"] });
      throw new Error(`Unexpected request ${path}`);
    };
    vi.stubGlobal("fetch", fetchFixture);

    renderPane();
    act(() => typeQuery(query));
    act(() => submit());
    await waitFor(() =>
      expect(container.querySelector(".head b")?.textContent).toBe("3"),
    );
    expect(searchesSent()).toBe(1);

    // A browser-side filter narrows the held report and sends no search request.
    act(() => button(uiText("en", "Filters")).click());
    const minimum = container.querySelector<HTMLInputElement>(
      '[aria-label="Minimum credits"]',
    );
    const maximum = container.querySelector<HTMLInputElement>(
      '[aria-label="Maximum credits"]',
    );
    expect(minimum?.min).toBe("5");
    expect(minimum?.max).toBe("5");
    expect(minimum?.value).toBe("5");
    expect(minimum?.classList.contains("front-handle")).toBe(true);
    expect(maximum?.min).toBe("5");
    expect(maximum?.max).toBe("5");
    expect(maximum?.value).toBe("5");
    expect(maximum?.classList.contains("front-handle")).toBe(false);
    await waitFor(() => {
      const storedFilters =
        store.getSnapshot().profiles[store.getSnapshot().currentProfileId].state
          .search.filters;
      expect(storedFilters.courseCreditsMin).toBeNull();
      expect(storedFilters.courseCreditsMax).toBeNull();
    });
    act(() => button(uiText("en", "Hide completed")).click());
    await waitFor(() =>
      expect(container.querySelector(".head b")?.textContent).toBe("2"),
    );
    expect(searchesSent()).toBe(1);
    const stored =
      store.getSnapshot().profiles[store.getSnapshot().currentProfileId].state;
    expect(stored.search.filters.hideCompleted).toBe(true);
    expect(
      container.querySelector(".filter-button")?.getAttribute("aria-label"),
    ).toBe(uiText("en", "Filters ({count} set)", { count: 1 }));

    // All covered reads its one answer over the current sets and narrows the list.
    act(() =>
      switchOption(
        uiText("en", "Prerequisites covered"),
        uiText("en", "All covered"),
      ).click(),
    );
    await waitFor(() =>
      expect(container.querySelector(".head b")?.textContent).toBe("1"),
    );
    const coverageRequests = requests.filter(
      (request) => request.path === "/api/prerequisites-covered",
    );
    expect(coverageRequests).toHaveLength(1);
    expect(
      coverageRequests[0].body as PrerequisitesCoveredRequest,
    ).toMatchObject({
      selected_courses: ["course-one"],
      completed_courses: ["course-one"],
      basis: "completed",
      mode: "all",
      include_inferred: true,
      active_only: true,
    });
  });
});
