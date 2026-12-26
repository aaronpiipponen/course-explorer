/** Proof that a plan link is read once, waits for its confirmation and writes only on import. */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlanLinkImport } from "./PlanLinkImport";
import type { CatalogueReport } from "../../api/types";
import { READ_CACHE_CAPACITY, ReadCache } from "../../app/readCache";
import { ReadCacheContext } from "../../app/readCacheContext";
import { StoreContext } from "../../state/context";
import { initialProfileState } from "../../state/defaults";
import {
  BROWSER_STORAGE_KEY,
  createBrowserStore,
  type BrowserStore,
} from "../../state/store";
import { encodePlanLink } from "../../state/planLink";
import { planKeysFor } from "../../test/planKeys";
import type { Profile } from "../../state/types";
import { validateProfile } from "../../state/validation";
import { uiText } from "../../shared/wording";
import { waitFor } from "../../test/waitFor";

const { readCatalogueMock } = vi.hoisted(() => ({
  readCatalogueMock:
    vi.fn<(signal?: AbortSignal) => Promise<CatalogueReport>>(),
}));

vi.mock("../../api/catalogue", () => ({ readCatalogue: readCatalogueMock }));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const originalMedia = globalThis.matchMedia;

const catalogue = {
  dataset_identity: "plan-link-import-test",
  courses: [
    {
      group_id: "course-a",
      code: "A",
      name_fi: null,
      name_en: "Course A",
      credits_min: "5",
      credits_max: "5",
      is_active: true,
    },
  ],
  modules: [],
  filter_options: {
    academic_year_start: 2026,
    course_academic_years: [2026],
    module_academic_years: [2026],
    course_credits_min: "0",
    course_credits_max: "60",
    module_credits_min: "0",
    module_credits_max: "120",
    credit_filter_step: "5",
    module_types: ["DegreeProgramme", "StudyModule", "GroupingModule"],
  },
} as unknown as CatalogueReport;

const importedProfile: Profile = {
  name: "Link plan",
  state: {
    ...initialProfileState(),
    language: "fi",
    selectedCourseIds: ["course-a"],
    completedCourseIds: ["course-a"],
  },
};

describe("plan link import", () => {
  let container: HTMLDivElement;
  let root: Root;
  let store: BrowserStore;
  let cache: ReadCache;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    // jsdom has no media queries. The dialog's notices draw their end state.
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
    readCatalogueMock.mockResolvedValue(catalogue);
    window.history.replaceState(null, "", "/");
    store = createBrowserStore(localStorage);
    cache = new ReadCache(catalogue.dataset_identity, READ_CACHE_CAPACITY);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    window.history.replaceState(null, "", "/");
    globalThis.matchMedia = originalMedia;
  });

  function dialogButton(name: string): HTMLButtonElement {
    const found = [
      ...document.body.querySelectorAll<HTMLButtonElement>(
        '[role="dialog"] button',
      ),
    ].find((button) => button.textContent?.trim() === name);
    if (!found) throw new Error(`The dialog button ${name} is missing`);
    return found;
  }

  function openLink(payload: string): void {
    window.history.replaceState(null, "", `/#plan=${payload}`);
  }

  it("reads a link once, waits for the confirmation and imports its profile", async () => {
    const payload = await encodePlanLink(
      importedProfile,
      planKeysFor(catalogue),
    );
    const before = localStorage.getItem(BROWSER_STORAGE_KEY);
    expect(before).not.toBeNull();

    openLink(payload);
    act(() =>
      root.render(
        createElement(
          ReadCacheContext.Provider,
          { value: cache },
          createElement(
            StoreContext.Provider,
            { value: store },
            createElement(PlanLinkImport),
          ),
        ),
      ),
    );
    await waitFor(() =>
      expect(document.body.querySelector('[role="dialog"]')).toBeTruthy(),
    );
    expect(window.location.hash).toBe("");
    expect(localStorage.getItem(BROWSER_STORAGE_KEY)).toBe(before);
    expect(document.body.textContent).toContain(
      uiText("en", "Import profile “{name}”?", { name: "Link plan" }),
    );

    act(() => dialogButton(uiText("en", "Cancel")).click());
    await waitFor(() =>
      expect(document.body.querySelector('[role="dialog"]')).toBeNull(),
    );
    expect(localStorage.getItem(BROWSER_STORAGE_KEY)).toBe(before);

    openLink(payload);
    act(() => window.dispatchEvent(new Event("hashchange")));
    await waitFor(() =>
      expect(document.body.querySelector('[role="dialog"]')).toBeTruthy(),
    );
    act(() => dialogButton(uiText("en", "Import")).click());
    await waitFor(() =>
      expect(document.body.querySelector('[role="dialog"]')).toBeNull(),
    );

    const saved = store.getSnapshot();
    const current = saved.profiles[saved.currentProfileId];
    expect(current.name).toBe("Link plan");
    const expectedState = validateProfile(importedProfile).state;
    expect(current.state).toEqual({
      ...expectedState,
      structure: { ...expectedState.structure, courseHolders: null },
    });
    expect(localStorage.getItem(BROWSER_STORAGE_KEY)).not.toBe(before);

    const afterImport = localStorage.getItem(BROWSER_STORAGE_KEY);
    openLink(payload.slice(0, payload.length - 8));
    act(() => window.dispatchEvent(new Event("hashchange")));
    await waitFor(() =>
      expect(document.body.textContent).toContain(
        uiText("fi", "The plan link could not be opened"),
      ),
    );
    expect(document.body.textContent).toContain(
      uiText("fi", "Invalid plan link"),
    );
    expect(localStorage.getItem(BROWSER_STORAGE_KEY)).toBe(afterImport);
    act(() => dialogButton(uiText("fi", "Close")).click());
    await waitFor(() =>
      expect(document.body.querySelector('[role="dialog"]')).toBeNull(),
    );
  });
});
