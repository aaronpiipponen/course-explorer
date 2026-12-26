/** Browser-state proof that the Discover list tabs keep their saved list and result rows without
    another write or request. */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  CourseSummary,
  DiscoveryRequest,
  RecommendationsRequest,
} from "../../api/types";
import { DiscoveryCacheContext } from "../../app/discoveryCacheContext";
import { DiscoveryReportCache } from "../../app/discoveryCache";
import { ReadCacheContext } from "../../app/readCacheContext";
import { READ_CACHE_CAPACITY, ReadCache } from "../../app/readCache";
import { StoreContext } from "../../state/context";
import {
  BROWSER_STORAGE_KEY,
  createBrowserStore,
  type BrowserStore,
} from "../../state/store";
import { uiText, type UiTextKey } from "../../shared/wording";
import { WebFeaturesContext } from "../../app/webFeaturesContext";
import { NoticeProvider } from "../../shared/NoticeProvider";
import { addToComparison } from "../compare/actions";
import { waitFor } from "../../test/waitFor";
import { DiscoverPane } from "./DiscoverPane";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const ROW_HEIGHT = 44;
const VIEWPORT_HEIGHT = 400;
const originalObserver = globalThis.ResizeObserver;
const originalOffsetHeight = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  "offsetHeight",
);
const originalClientHeight = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  "clientHeight",
);

function restore(target: object, name: string, value: unknown): void {
  if (value === undefined) Reflect.deleteProperty(target, name);
  else Reflect.set(target, name, value);
}

/** Give the virtual lookup a viewport and row heights, which jsdom does not lay out. */
function installGeometry(): void {
  const boxHeight = (element: HTMLElement) =>
    element.classList.contains("lookup-virtual-row")
      ? ROW_HEIGHT
      : element.classList.contains("lookup-virtual-list")
        ? VIEWPORT_HEIGHT
        : 0;
  for (const name of ["offsetHeight", "clientHeight"] as const)
    Object.defineProperty(HTMLElement.prototype, name, {
      configurable: true,
      get(this: HTMLElement) {
        return boxHeight(this);
      },
    });
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

describe("Discover list preservation", () => {
  let container: HTMLDivElement;
  let root: Root;
  let store: BrowserStore;
  let originalMatchMedia: typeof window.matchMedia;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    installGeometry();
    container = document.createElement("div");
    document.body.appendChild(container);
    store = createBrowserStore(localStorage);
    store.updateCurrent((state) => ({
      ...state,
      language: "en",
      selectedCourseIds: [],
      completedCourseIds: [],
      discover: { ...state.discover, list: "recommended" },
    }));
    originalMatchMedia = window.matchMedia;
    // The pane hosts the list tabs inline at a desktop width, and the phone options sheet holds no tabs.
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    window.matchMedia = originalMatchMedia;
    restore(globalThis, "ResizeObserver", originalObserver);
    restore(HTMLElement.prototype, "offsetHeight", originalOffsetHeight);
    restore(HTMLElement.prototype, "clientHeight", originalClientHeight);
    vi.unstubAllGlobals();
  });

  function render(
    embeddingsEnabled: boolean,
    prerequisitesEnabled = true,
    cache = new ReadCache("synthetic-dataset", READ_CACHE_CAPACITY),
    discoveryCache = new DiscoveryReportCache(
      "synthetic-dataset",
      localStorage,
    ),
  ): void {
    act(() =>
      root.render(
        createElement(
          StoreContext.Provider,
          { value: store },
          createElement(
            WebFeaturesContext.Provider,
            {
              value: {
                embeddings_enabled: embeddingsEnabled,
                inference_enabled: true,
                prerequisites_enabled: prerequisitesEnabled,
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
              { value: cache },
              createElement(
                DiscoveryCacheContext.Provider,
                {
                  value: discoveryCache,
                },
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

  function basisButton(label: UiTextKey): HTMLButtonElement {
    const group = container.querySelector<HTMLElement>(
      '[role="group"][aria-label="Discovery basis"]',
    );
    const button = [...(group?.querySelectorAll("button") ?? [])].find(
      (candidate) => candidate.textContent === uiText("en", label),
    );
    if (!button) throw new Error(`the ${label} basis button is missing`);
    return button;
  }

  function clickButton(button: HTMLButtonElement): void {
    act(() => button.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  }

  function textButton(text: string): HTMLButtonElement {
    const button = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ].find((candidate) => candidate.textContent?.trim() === text);
    if (!button) throw new Error(`the ${text} button is missing`);
    return button;
  }

  function discoveryReport(): Record<string, unknown> {
    return {
      dataset_identity: "synthetic-dataset",
      selected_group_ids: [],
      completed_group_ids: [],
      custom_group_ids: [],
      basis: "custom",
      mode: "all",
      display_language: "en",
      include_inferred: true,
      active_only: true,
      results: [],
      uses_assumed_credits: false,
      similarity_results: [],
    };
  }

  it("copies the showing basis on the first Custom choice", async () => {
    const requests: DiscoveryRequest[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_path: string, init?: RequestInit) => {
        requests.push(JSON.parse(String(init?.body)) as DiscoveryRequest);
        return new Response(JSON.stringify(discoveryReport()), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );
    act(() =>
      store.updateCurrent((state) => ({
        ...state,
        selectedCourseIds: ["course-c1", "course-s1"],
      })),
    );
    act(() =>
      store.recordStep(
        () => "Complete",
        () =>
          store.updateCurrent((state) => ({
            ...state,
            completedCourseIds: ["course-c1"],
          })),
      ),
    );
    render(true);
    await act(async () => {});

    // The first Custom choice is its own undo step, which restores the earlier basis and leaves
    // the older step in the history.
    clickButton(basisButton("Custom (basis)"));
    act(() => void store.undo());
    const profile = () => store.getSnapshot().profiles.default.state;
    expect(profile().discover.basis).toBe("completed");
    expect(profile().discover.customCourseIds).toBeNull();
    expect(profile().completedCourseIds).toEqual(["course-c1"]);
    expect(store.canUndo()).toBe(true);

    // The completed basis is showing, so the first Custom choice copies its list.
    clickButton(basisButton("Custom (basis)"));
    await act(async () => {});
    const discover = () => store.getSnapshot().profiles.default.state.discover;
    expect(discover().basis).toBe("custom");
    expect(discover().customCourseIds).toEqual(["course-c1"]);
    expect(requests.at(-1)?.basis).toBe("custom");
    expect(requests.at(-1)?.custom_courses).toEqual(["course-c1"]);

    // An edited list survives another basis and is not copied again on the next Custom choice.
    act(() =>
      store.updateCurrent((state) => ({
        ...state,
        discover: { ...state.discover, customCourseIds: ["course-s1"] },
      })),
    );
    clickButton(basisButton("Completed (basis)"));
    await act(async () => {});
    expect(discover().basis).toBe("completed");
    expect(discover().customCourseIds).toEqual(["course-s1"]);
    clickButton(basisButton("Custom (basis)"));
    await act(async () => {});
    expect(discover().customCourseIds).toEqual(["course-s1"]);
    expect(requests.at(-1)?.basis).toBe("custom");
    expect(requests.at(-1)?.custom_courses).toEqual(["course-s1"]);
  });

  it("adds and removes a course in the custom basis editor", async () => {
    const identity = "synthetic-dataset";
    const requests: DiscoveryRequest[] = [];
    const summaries = new Map(
      [
        ["course-c1", "C1", "Course C1"],
        ["course-p2", "P2", "Course P2"],
      ].map(([group_id, code, name]) => [
        group_id,
        {
          group_id,
          name_fi: null,
          name_en: name,
          code,
          credits_min: "5",
          credits_max: null,
          is_active: true,
          official_url: "https://example.invalid/example",
        } as CourseSummary,
      ]),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async (path: string, init?: RequestInit) => {
        if (path === "/api/course-summaries") {
          const body = JSON.parse(String(init?.body)) as {
            identifiers: string[];
          };
          return new Response(
            JSON.stringify({
              dataset_identity: identity,
              results: body.identifiers.map((id) => summaries.get(id)),
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        requests.push(JSON.parse(String(init?.body)) as DiscoveryRequest);
        return new Response(JSON.stringify(discoveryReport()), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );
    const cache = new ReadCache(identity, READ_CACHE_CAPACITY);
    cache.put(identity, JSON.stringify(["catalogue"]), {
      dataset_identity: identity,
      courses: [
        {
          group_id: "course-c1",
          code: "C1",
          name_fi: null,
          name_en: "Course C1",
          credits_min: "5",
          credits_max: null,
          is_active: true,
        },
        {
          group_id: "course-p2",
          code: "P2",
          name_fi: null,
          name_en: "Course P2",
          credits_min: "5",
          credits_max: null,
          is_active: true,
        },
      ],
      modules: [],
      filter_options: {
        academic_year_start: 2026,
        course_academic_years: [2026],
        module_academic_years: [2026],
        course_credits_min: "0",
        course_credits_max: "10",
        module_credits_min: null,
        module_credits_max: null,
        credit_filter_step: "1",
        module_types: [],
      },
    });
    act(() =>
      store.updateCurrent((state) => ({
        ...state,
        selectedCourseIds: ["course-c1"],
        completedCourseIds: ["course-c1"],
      })),
    );
    render(true, true, cache);
    await act(async () => {});
    clickButton(basisButton("Custom (basis)"));
    await act(async () => {});

    // The Edit basis chip opens the overlay over the copied one-course list.
    clickButton(textButton("Edit basis"));
    await act(async () => {});
    const input =
      container.querySelector<HTMLInputElement>(".root-picker input");
    expect(input).toBeTruthy();
    act(() => {
      const setValue = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set;
      setValue?.call(input, "P2");
      input?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {});
    // The search results open inside the editable list's frame, which stays mounted.
    expect(
      container.querySelector(".custom-basis-list .course-lookup-popover.open"),
    ).toBeTruthy();
    expect(
      container
        .querySelector(".custom-basis-list .custom-basis-rows")
        ?.getAttribute("aria-hidden"),
    ).toBe("true");
    const pick = container.querySelector<HTMLButtonElement>(
      '.root-picker button.prow[aria-label="Add P2 Course P2 to the basis"]',
    );
    expect(pick).toBeTruthy();
    clickButton(pick!);
    await act(async () => {});
    const discover = () => store.getSnapshot().profiles.default.state.discover;
    expect(discover().customCourseIds).toEqual(["course-c1", "course-p2"]);
    expect(discover().customEdited).toBe(true);

    // The same search row now marks the course as included and takes it out again.
    const included = container.querySelector<HTMLButtonElement>(
      '.root-picker button.prow.cur[aria-label="Remove P2 Course P2 from the basis"]',
    );
    expect(included).toBeTruthy();
    expect(included?.disabled).toBe(false);
    expect(included?.textContent).toContain(uiText("en", "- remove"));
    clickButton(included!);
    await act(async () => {});
    expect(discover().customCourseIds).toEqual(["course-c1"]);
    const readd = container.querySelector<HTMLButtonElement>(
      '.root-picker button.prow:not(.cur)[aria-label="Add P2 Course P2 to the basis"]',
    );
    expect(readd).toBeTruthy();
    expect(readd?.textContent).toContain(uiText("en", "+ add"));
    clickButton(readd!);
    await act(async () => {});
    expect(discover().customCourseIds).toEqual(["course-c1", "course-p2"]);
    // Editing the open basis sends nothing. The calculation waits for the overlay to close.
    const beforeClose = requests.length;
    await act(async () => {});
    expect(requests.length).toBe(beforeClose);
    expect(requests.at(-1)?.custom_courses).toEqual(["course-c1"]);

    // Closing the overlay runs one calculation with the final custom list.
    const closeBasis = () =>
      container.querySelector<HTMLButtonElement>(
        ".root-picker .root-picker-top .pill-btn",
      )!;
    clickButton(closeBasis());
    await act(async () => {});
    expect(requests.length).toBe(beforeClose + 1);
    expect(requests.at(-1)?.custom_courses).toEqual(["course-c1", "course-p2"]);

    // Removing both courses while the overlay is open sends nothing. Closing it leaves the empty
    // custom prompt without a request.
    clickButton(textButton("Edit basis"));
    await act(async () => {});
    clickButton(
      container.querySelector<HTMLButtonElement>(
        'button[aria-label="Remove C1 Course C1 from the basis"]',
      )!,
    );
    await act(async () => {});
    clickButton(
      container.querySelector<HTMLButtonElement>(
        'button[aria-label="Remove P2 Course P2 from the basis"]',
      )!,
    );
    await act(async () => {});
    expect(discover().customCourseIds).toEqual([]);
    expect(discover().customEdited).toBe(false);
    const beforeFinalClose = requests.length;
    clickButton(closeBasis());
    await act(async () => {});
    expect(requests.length).toBe(beforeFinalClose);
    expect(container.querySelector(".discover-empty")?.textContent).toContain(
      uiText("en", "Add a course to the custom basis to get suggestions."),
    );
  });

  it("opens a new profile on Recommended and keeps a saved list", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    localStorage.clear();
    store = createBrowserStore(localStorage);

    // A new profile opens Recommended courses while every list is served.
    render(true);
    expect(tabs().map((tab) => tab.textContent)).toEqual([
      uiText("en", "Recommended courses"),
      uiText("en", "Recommended modules"),
      uiText("en", "Next courses"),
    ]);
    expect(
      tabs()
        .find((tab) => tab.textContent === uiText("en", "Recommended courses"))
        ?.getAttribute("aria-selected"),
    ).toBe("true");
    expect(fetchSpy).not.toHaveBeenCalled();

    // A stored list is kept, and selecting it again writes nothing.
    act(() =>
      store.updateCurrent((state) => ({
        ...state,
        discover: { ...state.discover, list: "next" },
      })),
    );
    const saved = localStorage.getItem(BROWSER_STORAGE_KEY);
    render(true);
    expect(
      tabs()
        .find((tab) => tab.textContent === uiText("en", "Next courses"))
        ?.getAttribute("aria-selected"),
    ).toBe("true");
    act(() =>
      textButton(uiText("en", "Next courses")).dispatchEvent(
        new MouseEvent("click", { bubbles: true }),
      ),
    );
    expect(localStorage.getItem(BROWSER_STORAGE_KEY)).toBe(saved);

    // An embeddings-off site falls back to Next courses and keeps the stored list.
    render(false);
    expect(tabs().map((tab) => tab.textContent)).toEqual([
      uiText("en", "Next courses"),
    ]);
    expect(tabs()[0].getAttribute("aria-selected")).toBe("true");
    expect(store.getSnapshot().profiles.default.state.discover.list).toBe(
      "next",
    );

    act(() =>
      store.updateCurrent((state) => ({
        ...state,
        discover: { ...state.discover, list: "recommended" },
      })),
    );
    const recommendedSaved = localStorage.getItem(BROWSER_STORAGE_KEY);
    render(false);
    expect(tabs().map((tab) => tab.textContent)).toEqual([
      uiText("en", "Next courses"),
    ]);
    expect(tabs()[0].getAttribute("aria-selected")).toBe("true");
    expect(store.getSnapshot().profiles.default.state.discover.list).toBe(
      "recommended",
    );
    expect(localStorage.getItem(BROWSER_STORAGE_KEY)).toBe(recommendedSaved);
    expect(fetchSpy).not.toHaveBeenCalled();

    // Prerequisites off with embeddings on serves the two Recommended lists only and keeps the
    // stored list.
    render(true, false);
    expect(tabs().map((tab) => tab.textContent)).toEqual([
      uiText("en", "Recommended courses"),
      uiText("en", "Recommended modules"),
    ]);
    expect(tabs()[0].getAttribute("aria-selected")).toBe("true");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("preserves recommended result rows after another tab adds a comparison course", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    act(() =>
      store.updateCurrent((state) => ({
        ...state,
        selectedCourseIds: ["course-basis"],
        completedCourseIds: [],
        discover: { ...state.discover, list: "recommended", basis: "selected" },
      })),
    );
    const identity = "synthetic-dataset";
    const basisCourse: CourseSummary = {
      group_id: "course-basis",
      name_fi: null,
      name_en: "Basis course",
      code: "BASIS",
      credits_min: "5",
      credits_max: null,
      is_active: true,
      official_url: "https://example.invalid/basis",
    };
    const recommended: CourseSummary = {
      group_id: "course-rec",
      name_fi: null,
      name_en: "Recommended course",
      code: "REC",
      credits_min: "5",
      credits_max: null,
      is_active: true,
      official_url: "https://example.invalid/rec",
    };
    const request: DiscoveryRequest = {
      selected_courses: ["course-basis"],
      completed_courses: [],
      custom_courses: [],
      basis: "selected",
      mode: "all",
      display_language: "en",
      include_inferred: true,
      active_only: true,
    };
    // The Recommended courses read carries its own request shape, which keys its cache entry.
    const recommendationsRequest: RecommendationsRequest = {
      selected_courses: ["course-basis"],
      completed_courses: [],
      custom_courses: [],
      basis: "selected",
      display_language: "en",
      active_only: true,
    };
    const cache = new ReadCache(identity, READ_CACHE_CAPACITY);
    const discoveryCache = new DiscoveryReportCache(identity, localStorage);
    discoveryCache.put(
      identity,
      JSON.stringify(["recommended", recommendationsRequest]),
      {
        dataset_identity: identity,
        similarity_results: [
          {
            course: recommended,
            relatedness: 37,
            score: 1,
            overlap_with_basis: null,
            uses_derived_text: false,
          },
        ],
      },
    );
    discoveryCache.put(identity, JSON.stringify(["next", request]), {
      dataset_identity: identity,
      selected_group_ids: ["course-basis"],
      completed_group_ids: [],
      custom_group_ids: [],
      basis: "selected",
      mode: "all",
      display_language: "en",
      include_inferred: true,
      active_only: true,
      results: [
        {
          course: recommended,
          required_coverage: 100,
          recommended_coverage: null,
          depends_on_inferred: false,
        },
      ],
      uses_assumed_credits: true,
    });
    cache.put(
      identity,
      JSON.stringify(["course-summaries", ["course-basis"]]),
      {
        dataset_identity: identity,
        results: [basisCourse],
      },
    );

    render(true, true, cache, discoveryCache);
    await waitFor(() =>
      expect(
        container.querySelector('[data-course-id="course-rec"]'),
      ).toBeTruthy(),
    );
    const row = container.querySelector('[data-course-id="course-rec"]');
    const similarityNote = uiText(
      "en",
      "Similarity analysis is based on official teaching text and derived translations",
    );
    expect(
      container.querySelector(".discover-tier-note")?.textContent,
    ).toContain(similarityNote);
    expect(
      container.querySelector(".discover-tier")?.textContent,
    ).not.toContain(similarityNote);

    const hydrated = new DiscoveryReportCache(identity, localStorage);
    expect(
      hydrated.get(JSON.stringify(["recommended", recommendationsRequest])),
    ).toBeTruthy();
    const otherIdentity = new DiscoveryReportCache(
      "other-synthetic-dataset",
      localStorage,
    );
    expect(
      otherIdentity.get(
        JSON.stringify(["recommended", recommendationsRequest]),
      ),
    ).toBeUndefined();

    const other = createBrowserStore(localStorage);
    act(() => {
      addToComparison(other, "course-rec");
    });
    act(() => {
      store.refreshFromStorage();
    });

    expect(container.querySelector('[data-course-id="course-rec"]')).toBe(row);
    expect(container.querySelector(".discover-loading")).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();

    act(() =>
      store.updateCurrent((state) => ({
        ...state,
        discover: { ...state.discover, list: "next" },
      })),
    );
    render(true, true, cache, discoveryCache);
    await act(async () => {});
    await act(async () => {});
    // The assumed-credit caption belongs beside the Next-courses heading, not inside it.
    await waitFor(() => {
      expect(
        container.querySelector(".discover-tier")?.textContent,
      ).not.toContain(uiText("en", "Assumed credits used"));
      expect(
        container.querySelector(".discover-tier-note")?.textContent,
      ).toContain(uiText("en", "Assumed credits used"));
    });
  });

  it("keys Discover on the chosen basis list and narrows Not selected from live selection", async () => {
    const identity = "synthetic-dataset";
    const requests: RecommendationsRequest[] = [];
    const summary = (
      id: string,
      code: string,
      name: string,
    ): CourseSummary => ({
      group_id: id,
      name_fi: null,
      name_en: name,
      code,
      credits_min: "5",
      credits_max: null,
      is_active: true,
      official_url: `https://example.invalid/${id}`,
    });
    const report = {
      dataset_identity: identity,
      similarity_results: [
        {
          course: summary("course-rec-a", "REC-A", "Recommended A"),
          relatedness: 70,
          score: 1,
          overlap_with_basis: null,
          uses_derived_text: false,
        },
        {
          course: summary("course-rec-b", "REC-B", "Recommended B"),
          relatedness: 60,
          score: 1,
          overlap_with_basis: null,
          uses_derived_text: false,
        },
      ],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (path: string, init?: RequestInit) => {
        if (path === "/api/course-summaries") {
          return new Response(
            JSON.stringify({ dataset_identity: identity, results: [] }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        requests.push(JSON.parse(String(init?.body)) as RecommendationsRequest);
        return new Response(JSON.stringify(report), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );
    act(() =>
      store.updateCurrent((state) => ({
        ...state,
        language: "en",
        selectedCourseIds: ["course-a"],
        completedCourseIds: ["course-a"],
        discover: {
          ...state.discover,
          list: "recommended",
          basis: "completed",
        },
      })),
    );
    const recommendationsRequest: RecommendationsRequest = {
      selected_courses: [],
      completed_courses: ["course-a"],
      custom_courses: [],
      basis: "completed",
      display_language: "en",
      active_only: true,
    };
    const cache = new ReadCache(identity, READ_CACHE_CAPACITY);
    const discoveryCache = new DiscoveryReportCache(identity, localStorage);
    discoveryCache.put(
      identity,
      JSON.stringify(["recommended", recommendationsRequest]),
      report,
    );
    render(true, true, cache, discoveryCache);
    const courseRow = (id: string) =>
      container.querySelector(`[data-course-id="${id}"]`);
    await waitFor(() => expect(courseRow("course-rec-a")).toBeTruthy());
    expect(courseRow("course-rec-b")).toBeTruthy();
    const rowA = courseRow("course-rec-a");
    expect(requests).toHaveLength(0);

    // Selecting a course outside the Completed basis changes no request key and keeps the rows.
    act(() =>
      store.updateCurrent((state) => ({
        ...state,
        selectedCourseIds: ["course-a", "course-rec-a"],
      })),
    );
    await act(async () => {});
    expect(requests).toHaveLength(0);
    expect(courseRow("course-rec-a")).toBe(rowA);

    const filterOption = (label: string): HTMLButtonElement => {
      const group = container.querySelector(
        `[role="group"][aria-label="${uiText("en", "Selected filter")}"]`,
      );
      const button = [
        ...(group?.querySelectorAll<HTMLButtonElement>("button") ?? []),
      ].find((candidate) => candidate.textContent?.trim() === label);
      if (!button) throw new Error(`the ${label} filter option is missing`);
      return button;
    };
    const chooseFilter = (label: string) =>
      act(() =>
        filterOption(label).dispatchEvent(
          new MouseEvent("click", { bubbles: true }),
        ),
      );

    chooseFilter(uiText("en", "Not selected"));
    await waitFor(() => expect(courseRow("course-rec-a")).toBeNull());
    expect(courseRow("course-rec-b")).toBeTruthy();
    expect(requests).toHaveLength(0);

    chooseFilter(uiText("en", "Selected"));
    await waitFor(() => expect(courseRow("course-rec-a")).toBeTruthy());
    expect(courseRow("course-rec-b")).toBeNull();
    expect(requests).toHaveLength(0);

    // Marking a course completed changes the chosen basis list and sends one request carrying only
    // that list.
    act(() =>
      store.updateCurrent((state) => ({
        ...state,
        selectedCourseIds: ["course-a", "course-rec-a", "course-rec-b"],
        completedCourseIds: ["course-a", "course-rec-b"],
      })),
    );
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toEqual({
      selected_courses: [],
      completed_courses: ["course-a", "course-rec-b"],
      custom_courses: [],
      basis: "completed",
      display_language: "en",
      active_only: true,
    });
  });
});
