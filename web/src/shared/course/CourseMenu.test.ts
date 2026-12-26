/** The shared course menu's holder removal and its Similar courses and What this opens Discover actions. */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CourseSummary } from "../../api/types";
import { READ_CACHE_CAPACITY, ReadCache } from "../../app/readCache";
import { ReadCacheContext } from "../../app/readCacheContext";
import { getActiveTab, setActiveTab } from "../../app/sessionTab";
import { WebFeaturesContext } from "../../app/webFeaturesContext";
import { StoreContext } from "../../state/context";
import { createBrowserStore, type BrowserStore } from "../../state/store";
import { NoticeProvider } from "../NoticeProvider";
import { NoticeStack } from "../NoticeStack";
import { uiText } from "../wording";
import { UndoShortcut } from "../../app/UndoShortcut";
import { CourseMenu } from "./CourseMenu";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const COURSE: CourseSummary = {
  group_id: "course-1",
  code: "TEST.101",
  name_fi: "Testikurssi",
  name_en: "Test course",
  credits_min: "5",
  credits_max: null,
  is_active: true,
  official_url: "https://example.invalid/course-1",
};

const FEATURES = {
  embeddings_enabled: false,
  inference_enabled: false,
  prerequisites_enabled: true,
  dataset_identity: "test-dataset",
  display_label: "example-uni",
  university_names: { en: "Example University", fi: "Esimerkkiyliopisto" },
  source_attribution: { en: "Source attribution", fi: "Lähdemerkintä" },
  assumed_course_credits: "5",
  instance_key: "test-site",
  study_plan_script: null,
  study_plan_formats: [],
};

/** Let the menu mount and its deferred write settle. */
async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
}

const originalMedia = globalThis.matchMedia;

function restore(target: object, name: string, value: unknown) {
  if (value === undefined) Reflect.deleteProperty(target, name);
  else Reflect.set(target, name, value);
}

describe("course menu remove from holder", () => {
  let container: HTMLDivElement;
  let root: Root;
  let store: BrowserStore;
  let cache: ReadCache;

  beforeEach(() => {
    // jsdom has no media queries, and the notice stack reads the motion and phone preferences.
    globalThis.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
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
    cache = new ReadCache(FEATURES.dataset_identity, READ_CACHE_CAPACITY);
    store.updateCurrent((state) => ({
      ...state,
      selectedCourseIds: [COURSE.group_id],
      structure: {
        ...state.structure,
        coursePlacements: { [COURSE.group_id]: "module-1" },
        courseHolders: {
          [COURSE.group_id]: {
            group_id: "module-1",
            name_fi: "Testimoduuli",
            name_en: "Test module",
          },
        },
      },
    }));
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    restore(globalThis, "matchMedia", originalMedia);
  });

  function menuItem(label: string): HTMLElement | undefined {
    return [
      ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ].find((item) => item.textContent?.trim().startsWith(label));
  }

  async function renderMenu(features: typeof FEATURES): Promise<void> {
    await act(async () => {
      root.render(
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
                createElement(UndoShortcut),
                createElement(CourseMenu, {
                  course: COURSE,
                  open: true,
                  onOpenChange: () => {},
                  children: createElement(
                    "button",
                    { type: "button" },
                    "Open menu",
                  ),
                }),
                createElement(NoticeStack, { tab: "discover" }),
              ),
            ),
          ),
        ),
      );
    });
    await settle();
  }

  it("opens Discover from a course and offers the actions only while their switches are on", async () => {
    await renderMenu({ ...FEATURES, embeddings_enabled: true });
    expect(menuItem(uiText("en", "Similar courses"))).toBeDefined();
    expect(menuItem(uiText("en", "What this opens"))).toBeDefined();

    const discover = () =>
      store.getSnapshot().profiles[store.getSnapshot().currentProfileId].state
        .discover;

    const similar = menuItem(uiText("en", "Similar courses"));
    if (!similar) throw new Error("The similar-courses item is missing");
    await act(async () => {
      similar.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await settle();
    expect(discover().basis).toBe("custom");
    expect(discover().customCourseIds).toEqual([COURSE.group_id]);
    expect(discover().list).toBe("recommended");
    expect(getActiveTab()).toBe("discover");
    expect(container.querySelector(".toast")?.textContent).toContain(
      uiText("en", "Custom basis: {basis}", { basis: COURSE.code }),
    );
    const similarRows = container.querySelectorAll(".toast-motion");
    expect(similarRows).toHaveLength(1);
    expect(similarRows[0].textContent).toContain(
      uiText("en", "Custom basis: {basis}", { basis: COURSE.code }),
    );
    expect(
      similarRows[0].querySelector(".toast-action")?.textContent,
    ).toContain(uiText("en", "Undo"));

    const opens = menuItem(uiText("en", "What this opens"));
    if (!opens) throw new Error("The what-this-opens item is missing");
    await act(async () => {
      opens.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await settle();
    expect(discover().list).toBe("next");
    expect(discover().mode).toBe("at_least_one");
    expect(discover().customCourseIds).toEqual([COURSE.group_id]);
    const stackedRows = container.querySelectorAll(".toast-motion");
    expect(stackedRows).toHaveLength(2);
    for (const row of stackedRows)
      expect(row.textContent).toContain(
        uiText("en", "Custom basis: {basis}", { basis: COURSE.code }),
      );
    expect(stackedRows[0].querySelector(".toast-action")).not.toBeNull();
    expect(stackedRows[0].textContent?.match(/Undo/g)?.length ?? 0).toBe(1);
    expect(stackedRows[1].textContent).toContain(
      uiText("en", "Custom basis: {basis}", { basis: COURSE.code }),
    );
    expect(stackedRows[1].querySelector(".toast-action")).toBeNull();

    // A list edited by hand is replaced only after the confirmation, and Undo brings it back.
    act(() =>
      store.updateCurrent((state) => ({
        ...state,
        discover: {
          ...state.discover,
          customCourseIds: ["course-edited"],
          customEdited: true,
        },
      })),
    );
    const answer = async (label: string) => {
      const button = [
        ...document.querySelectorAll<HTMLButtonElement>(
          '[role="dialog"] button',
        ),
      ].find((candidate) => candidate.textContent === label);
      if (!button) throw new Error(`The ${label} button is missing`);
      await act(async () => button.click());
      await settle();
    };
    const choose = async () => {
      await act(async () => {
        menuItem(uiText("en", "What this opens"))!.dispatchEvent(
          new MouseEvent("click", { bubbles: true }),
        );
      });
      await settle();
    };
    await choose();
    await answer(uiText("en", "Cancel"));
    expect(discover().customCourseIds).toEqual(["course-edited"]);
    expect(document.activeElement?.textContent).toBe("Open menu");
    await choose();
    await answer(uiText("en", "Replace"));
    expect(discover().customCourseIds).toEqual([COURSE.group_id]);
    act(() => void store.undo());
    expect(discover().customCourseIds).toEqual(["course-edited"]);
    expect(discover().customEdited).toBe(true);

    // A site with both switches off offers neither action and keeps the completion entry.
    await renderMenu({
      ...FEATURES,
      embeddings_enabled: false,
      prerequisites_enabled: false,
    });
    expect(menuItem(uiText("en", "Similar courses"))).toBeUndefined();
    expect(menuItem(uiText("en", "What this opens"))).toBeUndefined();
    expect(menuItem(uiText("en", "Mark completed"))).toBeDefined();

    // A Ctrl+Z whose storage write is refused shows the error and keeps the step.
    act(() => {
      store.recordStep(
        () => "Test step",
        () =>
          store.updateCurrent((state) => ({
            ...state,
            selectedCourseIds: ["course-step"],
          })),
      );
    });
    const refused = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementationOnce(() => {
        throw new DOMException("QuotaExceededError", "QuotaExceededError");
      });
    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "z",
          ctrlKey: true,
          bubbles: true,
        }),
      );
    });
    await settle();
    refused.mockRestore();
    expect(container.querySelector(".error-notice")).not.toBeNull();
    expect(store.canUndo()).toBe(true);
  });

  it("names the holder outside Structure and moves the course to Unplaced", async () => {
    await act(async () => {
      root.render(
        createElement(
          StoreContext.Provider,
          { value: store },
          createElement(
            WebFeaturesContext.Provider,
            { value: FEATURES },
            createElement(
              NoticeProvider,
              null,
              createElement(CourseMenu, {
                course: COURSE,
                open: true,
                onOpenChange: () => {},
                children: createElement(
                  "button",
                  { type: "button" },
                  "Open menu",
                ),
              }),
              createElement(NoticeStack, { tab: "search" }),
            ),
          ),
        ),
      );
    });
    await settle();

    // The prerequisites switch adds the divider above its action, and the discovery group adds
    // one of its own.
    expect(document.querySelectorAll('[role="separator"]')).toHaveLength(4);

    // The card sits on a surface without Structure's flag, which must still offer the holder.
    const remove = [
      ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ].find(
      (item) =>
        item.textContent ===
        uiText("en", "Remove from {name}", { name: "Test module" }),
    );
    expect(remove).toBeDefined();

    await act(async () => {
      remove!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await settle();

    const state =
      store.getSnapshot().profiles[store.getSnapshot().currentProfileId].state;
    expect(state.selectedCourseIds).toContain(COURSE.group_id);
    expect(state.structure.coursePlacements[COURSE.group_id]).toBeNull();
    expect(state.structure.courseHolders?.[COURSE.group_id]).toBeUndefined();
    expect(container.querySelector(".toast")?.textContent).toContain(
      COURSE.code,
    );
    // The notice's action slot carries the undo of the recorded step.
    expect(
      [...container.querySelectorAll(".toast .toast-action")].map(
        (action) => action.textContent,
      ),
    ).toContain(uiText("en", "Undo"));

    // A site whose prerequisites switch is off does not offer the hidden graph.
    await act(async () => {
      root.render(
        createElement(
          StoreContext.Provider,
          { value: store },
          createElement(
            WebFeaturesContext.Provider,
            { value: { ...FEATURES, prerequisites_enabled: false } },
            createElement(
              NoticeProvider,
              null,
              createElement(CourseMenu, {
                course: COURSE,
                open: true,
                onOpenChange: () => {},
                children: createElement(
                  "button",
                  { type: "button" },
                  "Open menu",
                ),
              }),
              createElement(NoticeStack, { tab: "search" }),
            ),
          ),
        ),
      );
    });
    await settle();
    // Both switches are off, so the divider above the Unplaced action and the one above the guide remain.
    expect(document.querySelectorAll('[role="separator"]')).toHaveLength(2);
    const offered = [
      ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ].map((item) => item.textContent ?? "");
    // The same render produced the menu, so the missing graph is the switch and not an empty menu.
    expect(
      offered.some((text) => text.includes(uiText("en", "Mark completed"))),
    ).toBe(true);
    expect(
      offered.some((text) =>
        text.includes(uiText("en", "Open prerequisite graph")),
      ),
    ).toBe(false);

    // An unknown holder map disables the selected course's one structure action.
    act(() =>
      store.updateCurrent((state) => ({
        ...state,
        structure: { ...state.structure, courseHolders: null },
      })),
    );
    await renderMenu(FEATURES);
    const disabled = menuItem(uiText("en", "Add to Unplaced studies"));
    expect(disabled).toBeDefined();
    expect(disabled?.getAttribute("aria-disabled")).toBe("true");
    const texts = [
      ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ].map((item) => item.textContent?.trim() ?? "");
    expect(texts.some((text) => text.startsWith("Remove from"))).toBe(false);
    expect(texts.some((text) => text.startsWith("Move to"))).toBe(false);

    // An unselected course keeps its working addition, which changes only the selection.
    act(() =>
      store.updateCurrent((state) => ({
        ...state,
        selectedCourseIds: [],
        structure: { ...state.structure, coursePlacements: {} },
      })),
    );
    await renderMenu(FEATURES);
    const enabled = menuItem(uiText("en", "Add to Unplaced studies"));
    expect(enabled).toBeDefined();
    expect(enabled?.getAttribute("aria-disabled")).not.toBe("true");
    await act(async () => {
      enabled!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await settle();
    const afterAdd =
      store.getSnapshot().profiles[store.getSnapshot().currentProfileId].state;
    expect(afterAdd.selectedCourseIds).toContain(COURSE.group_id);
    expect(afterAdd.structure.coursePlacements).toEqual({});
  });
});
