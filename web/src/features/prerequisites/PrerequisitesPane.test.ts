/** Browser-state proof that a refused compile shows the refusal tip without the route control. */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { READ_CACHE_CAPACITY, ReadCache } from "../../app/readCache";
import { ReadCacheContext } from "../../app/readCacheContext";
import { WebFeaturesContext } from "../../app/webFeaturesContext";
import { NoticeProvider } from "../../shared/NoticeProvider";
import { StoreContext } from "../../state/context";
import { createBrowserStore, type BrowserStore } from "../../state/store";
import { uiText } from "../../shared/wording";
import { PrerequisitesPane } from "./PrerequisitesPane";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("./usePrerequisiteReport", async () => {
  const { GraphTooLargeError } = await import("../../api/http");
  return {
    usePrerequisiteReport: () => ({
      report: null,
      loading: false,
      error: new GraphTooLargeError(),
      ready: false,
    }),
  };
});

vi.mock("./usePrerequisiteInputs", () => ({
  usePrerequisiteInputs: () => ({
    request: null,
    key: "",
    active: true,
    graphRequest: null,
    graphKey: null,
    graphInputError: null,
    graphInputsPending: false,
  }),
}));

vi.mock("./route/useMinimumRoute", () => ({
  useMinimumRoute: () => ({
    result: null,
    calculating: false,
    error: null,
    expanded: false,
    find() {},
    clear() {},
    setExpanded() {},
  }),
}));

vi.mock("./RootBox", () => ({ RootBox: () => null }));
vi.mock("./graph/PrerequisiteGraph", () => ({ PrerequisiteGraph: () => null }));
vi.mock("./route/RefusedGraph", () => ({ RefusedGraph: () => null }));
vi.mock("../../shared/course/useCourseSummaries", () => ({
  useCourseSummaries: () => ({ courses: [], error: null }),
}));

describe("Prerequisites pane compile refusal", () => {
  let container: HTMLDivElement;
  let root: Root;
  let store: BrowserStore;
  let originalMatchMedia: typeof window.matchMedia;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    container = document.createElement("div");
    document.body.appendChild(container);
    store = createBrowserStore(localStorage);
    store.updateCurrent((state) => ({
      ...state,
      language: "en",
      selectedCourseIds: [],
      completedCourseIds: [],
      prerequisites: { ...state.prerequisites, rootCourseId: "course-a" },
    }));
    originalMatchMedia = window.matchMedia;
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
  });

  it("shows a refused compile with the tip and without a route control", () => {
    const cache = new ReadCache("synthetic-dataset", READ_CACHE_CAPACITY);
    act(() =>
      root.render(
        createElement(
          StoreContext.Provider,
          { value: store },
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
              { value: cache },
              createElement(
                NoticeProvider,
                null,
                createElement(PrerequisitesPane),
              ),
            ),
          ),
        ),
      ),
    );

    expect(container.textContent).toContain(
      uiText("en", "This prerequisite graph is too large to draw."),
    );
    expect(container.textContent).toContain(
      uiText(
        "en",
        "Tip: turn off Recommended or Inferred, or turn on Active only, to shrink the graph.",
      ),
    );
    expect(container.querySelector('[aria-label="Minimum route"]')).toBeNull();
    expect(
      container.querySelector<HTMLButtonElement>(".root-recenter")?.disabled,
    ).toBe(true);
  });
});
