/** Shell wording: the language control re-renders words and leaves study state alone. */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { StoreContext } from "../state/context";
import { BrowserStore, createBrowserStore } from "../state/store";
import { uiText } from "../shared/wording";
import { TopBar } from "./TopBar";
import { AppFooter } from "./AppFooter";
import { WebFeaturesContext } from "./webFeaturesContext";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const FOOTER =
  "This is an independent project that is not affiliated with {university}.";
const UNIVERSITY = {
  en: "Example University",
  fi: "Esimerkkiyliopisto",
};
const SOURCE = {
  en: "English source attribution",
  fi: "Suomenkielinen lähdemerkintä",
};

const originalMedia = globalThis.matchMedia;
const originalObserver = globalThis.ResizeObserver;

function restore(target: object, name: string, value: unknown) {
  if (value === undefined) Reflect.deleteProperty(target, name);
  else Reflect.set(target, name, value);
}

describe("shell language", () => {
  let container: HTMLDivElement;
  let root: Root;
  let store: BrowserStore;

  beforeEach(() => {
    // jsdom has no layout observer or media queries, and the shell measures its header at mount.
    globalThis.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    localStorage.clear();
    sessionStorage.clear();
    container = document.createElement("div");
    document.body.appendChild(container);
    store = createBrowserStore(localStorage);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    restore(globalThis, "matchMedia", originalMedia);
    restore(globalThis, "ResizeObserver", originalObserver);
  });

  it("switches shell wording with the profile language without changing study state", () => {
    store.updateCurrent((state) => ({
      ...state,
      selectedCourseIds: ["canonical-a"],
      completedCourseIds: ["canonical-a"],
      search: { ...state.search, query: "kept query" },
    }));
    const seeded = structuredClone(store.getSnapshot().profiles.default.state);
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
                university_names: UNIVERSITY,
                source_attribution: SOURCE,
                assumed_course_credits: "5",
                instance_key: "test-site",
                study_plan_script: null,
                study_plan_formats: [],
              },
            },
            createElement(TopBar, {
              repositoryUrl: "https://github.com/owner/repo",
              openDocs: () => {},
              openFeedback: () => {},
            }),
            createElement(AppFooter),
          ),
        ),
      ),
    );
    const footer = container.querySelector(".app-footer-notice");
    const source = container.querySelector(".app-footer-source");
    expect(container.querySelector(".app-footer a")).toBeNull();
    const tab = container.querySelector(".nav-tab");
    const feedback = container.querySelector('a[href="/feedback"]');
    const control =
      container.querySelector<HTMLButtonElement>(".language-switch");
    expect(footer?.textContent).toBe(
      uiText("en", FOOTER, { university: UNIVERSITY.en }),
    );
    expect(source?.textContent).toBe(SOURCE.en);
    expect(tab?.textContent).toBe(uiText("en", "Search"));
    expect(feedback?.textContent).toBe(uiText("en", "Feedback"));
    expect(control?.getAttribute("aria-label")).toBe(
      uiText("en", "App language: {language}", { language: "EN" }),
    );

    act(() =>
      control?.dispatchEvent(new MouseEvent("click", { bubbles: true })),
    );

    expect(store.getSnapshot().profiles.default.state.language).toBe("fi");
    expect(footer?.textContent).toBe(
      uiText("fi", FOOTER, { university: UNIVERSITY.fi }),
    );
    expect(source?.textContent).toBe(SOURCE.fi);
    expect(tab?.textContent).toBe(uiText("fi", "Search"));
    expect(feedback?.textContent).toBe(uiText("fi", "Feedback"));
    expect(control?.getAttribute("aria-label")).toBe(
      uiText("fi", "App language: {language}", { language: "FI" }),
    );
    const switched = store.getSnapshot().profiles.default.state;
    // Only the language field moves. The profile name and every study slice are untouched.
    expect({ ...switched, language: seeded.language }).toEqual(seeded);
    expect(store.getSnapshot().profiles.default.name).toBe("My plan");

    act(() =>
      control?.dispatchEvent(new MouseEvent("click", { bubbles: true })),
    );
    expect(store.getSnapshot().profiles.default.state.language).toBe("en");
    expect(footer?.textContent).toBe(
      uiText("en", FOOTER, { university: UNIVERSITY.en }),
    );
    expect(source?.textContent).toBe(SOURCE.en);
    expect(store.getSnapshot().profiles.default.state).toEqual(seeded);
  });
});
