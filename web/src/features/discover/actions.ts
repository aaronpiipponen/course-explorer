/** Discover control mutations use the sole browser-store persistence path. */
import type { BrowserStore } from "../../state/store";
import { setActiveTab } from "../../app/sessionTab";
import { uiText } from "../../shared/wording";
import type { DisplayLanguage } from "../../state/types";
import type { DiscoveryBasis, DiscoverState } from "./state";

/** Merge one discovery control patch into the current profile. */
export function setDiscoverOptions(
  store: BrowserStore,
  patch: Partial<DiscoverState>,
): void {
  store.updateCurrent((state) => ({
    ...state,
    discover: { ...state.discover, ...patch },
  }));
}

/**
 * Choose one discovery basis, copying the showing automatic basis on the first Custom choice.
 *
 * The stored custom list is kept once it exists, so a later choice of Completed or Selected and a
 * return to Custom bring back the user's own list. An empty list stays empty rather than recopying.
 */
export function chooseDiscoverBasis(
  store: BrowserStore,
  basis: DiscoveryBasis,
): void {
  const { profiles, currentProfileId } = store.getSnapshot();
  const creates =
    basis === "custom" &&
    profiles[currentProfileId].state.discover.customCourseIds === null;
  const choose = () =>
    store.updateCurrent((state) => {
      const current = state.discover;
      const customCourseIds =
        basis === "custom" && current.customCourseIds === null
          ? current.basis === "selected"
            ? [...state.selectedCourseIds]
            : [...state.completedCourseIds]
          : current.customCourseIds;
      return {
        ...state,
        discover: { ...current, basis, customCourseIds },
      };
    });
  if (!creates) {
    choose();
    return;
  }
  store.recordStep(
    (language) => {
      const copiedBasis =
        profiles[currentProfileId].state.discover.basis === "selected"
          ? "Selected (basis)"
          : "Completed (basis)";
      return uiText(language, "Custom basis: {basis}", {
        basis: uiText(language, copiedBasis),
      });
    },
    choose,
    { discoverView: true },
  );
}

/**
 * Open Discover on one course set as the custom basis.
 *
 * The list replaces whatever custom list the profile held, chooses Custom, selects the requested
 * list and puts Next courses in the Partly covered mode. The tab switch and the basis notice
 * follow the one recorded write, so a failed write leaves the tab and the notices as they were.
 * `show` is its caller's undoable notice, which carries the same text as the step's label.
 */
export function openDiscoverFromBasis(
  store: BrowserStore,
  show: (text: (language: DisplayLanguage) => string) => void,
  basis: {
    courseIds: readonly string[];
    list: DiscoverState["list"];
    label: (language: DisplayLanguage) => string;
  },
): void {
  const courseIds = [...new Set(basis.courseIds)];
  const text = (language: DisplayLanguage) =>
    uiText(language, "Custom basis: {basis}", { basis: basis.label(language) });
  store.recordStep(
    text,
    () =>
      store.updateCurrent((state) => ({
        ...state,
        discover: {
          ...state.discover,
          basis: "custom",
          customCourseIds: courseIds,
          customEdited: false,
          list: basis.list,
          mode: basis.list === "next" ? "at_least_one" : state.discover.mode,
        },
      })),
    { discoverView: true },
  );
  setActiveTab("discover");
  show(text);
}

/** Add one canonical course identity to the custom basis list. */
export function addCustomBasisCourse(
  store: BrowserStore,
  groupId: string,
): void {
  store.recordStep(
    (language) => uiText(language, "Course added to the custom basis"),
    () =>
      store.updateCurrent((state) => {
        const customCourseIds = state.discover.customCourseIds ?? [];
        if (customCourseIds.includes(groupId)) return state;
        return {
          ...state,
          discover: {
            ...state.discover,
            customCourseIds: [...customCourseIds, groupId],
            customEdited: true,
          },
        };
      }),
  );
}

/** Remove one canonical course identity from the custom basis list. */
export function removeCustomBasisCourse(
  store: BrowserStore,
  groupId: string,
): void {
  store.recordStep(
    (language) => uiText(language, "Course removed from the custom basis"),
    () =>
      store.updateCurrent((state) => {
        const customCourseIds = state.discover.customCourseIds ?? [];
        if (!customCourseIds.includes(groupId)) return state;
        const remaining = customCourseIds.filter(
          (identity) => identity !== groupId,
        );
        return {
          ...state,
          discover: {
            ...state.discover,
            customCourseIds: remaining,
            // An emptied list holds no hand edit to replace.
            customEdited: remaining.length > 0,
          },
        };
      }),
  );
}
