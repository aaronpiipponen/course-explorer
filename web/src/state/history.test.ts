/** The undo history of one browser tab: its covered slice, its grouping, its bound and its refusal. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { coveredState, UNDO_HISTORY_LIMIT } from "./history";
import { initialProfileState } from "./defaults";
import { createBrowserStore } from "./store";

const label = (text: string) => () => text;

describe("profile undo history", () => {
  beforeEach(() => localStorage.clear());

  it("undoes steps in order, groups one action's writes and stays bounded", () => {
    const store = createBrowserStore(localStorage);
    const state = () =>
      store.getSnapshot().profiles[store.getSnapshot().currentProfileId].state;

    // Two writes of one action are one step, and one undo restores both.
    store.recordStep(label("Two writes"), () => {
      store.updateCurrent((current) => ({
        ...current,
        selectedCourseIds: ["course-a"],
      }));
      store.updateCurrent((current) => ({
        ...current,
        completedCourseIds: ["course-a"],
      }));
    });
    expect(state().completedCourseIds).toEqual(["course-a"]);
    const first = store.undo();
    expect(first.kind).toBe("undone");
    expect(first.kind === "undone" && first.label("en")).toBe("Two writes");
    expect(state().selectedCourseIds).toEqual([]);
    expect(state().completedCourseIds).toEqual([]);
    expect(store.undo()).toEqual({ kind: "empty" });

    // A view setting typed after the step survives its undo, and the covered fields do not.
    store.recordStep(label("Select"), () =>
      store.updateCurrent((current) => ({
        ...current,
        selectedCourseIds: ["course-b"],
      })),
    );
    store.updateCurrent((current) => ({
      ...current,
      search: { ...current.search, query: "typed after" },
    }));
    expect(store.undo().kind).toBe("undone");
    expect(state().selectedCourseIds).toEqual([]);
    expect(state().search.query).toBe("typed after");
    const before = initialProfileState();
    expect(coveredState(state())).toEqual(coveredState(before));

    // An own unlabeled covered write, such as the derived holders, is folded into the step
    // instead of making the undo refuse.
    store.recordStep(label("Structure"), () =>
      store.updateCurrent((current) => ({
        ...current,
        structure: { ...current.structure, programmeGroupIds: ["root-a"] },
      })),
    );
    store.updateCurrent((current) => ({
      ...current,
      structure: {
        ...current.structure,
        courseHolders: {
          "course-a": { group_id: "root-a", name_fi: null, name_en: null },
        },
      },
    }));
    expect(store.undo().kind).toBe("undone");
    expect(state().structure.programmeGroupIds).toEqual([]);
    expect(state().structure.courseHolders).toEqual({});

    // The history keeps the newest steps and drops the oldest beyond its limit.
    for (let index = 0; index <= UNDO_HISTORY_LIMIT; index += 1)
      store.recordStep(label(`Step ${index}`), () =>
        store.updateCurrent((current) => ({
          ...current,
          selectedCourseIds: [`course-${index}`],
        })),
      );
    for (let index = 0; index < UNDO_HISTORY_LIMIT; index += 1)
      expect(store.undo().kind).toBe("undone");
    expect(state().selectedCourseIds).toEqual(["course-0"]);
    expect(store.undo()).toEqual({ kind: "empty" });

    // An overwriting import is one whole-state step, so its undo restores everything it replaced.
    const earlier = structuredClone(state());
    store.overwriteProfile(
      store.getSnapshot().currentProfileId,
      {
        ...initialProfileState(),
        selectedCourseIds: ["course-z"],
        language: "fi",
      },
      label("Import into My plan"),
    );
    expect(state().selectedCourseIds).toEqual(["course-z"]);
    expect(store.undo().kind).toBe("undone");
    expect(state()).toEqual(earlier);
  });

  it("refuses and clears after another tab's covered change, and clears on a profile switch", () => {
    const first = createBrowserStore(localStorage);
    const second = createBrowserStore(localStorage);
    const currentId = first.getSnapshot().currentProfileId;
    const state = () => first.getSnapshot().profiles[currentId].state;

    first.recordStep(label("Complete"), () =>
      first.updateCurrent((current) => ({
        ...current,
        selectedCourseIds: ["course-a"],
        completedCourseIds: ["course-a"],
      })),
    );
    // Another tab changes the same covered slice, which the open tab never merges with.
    second.updateCurrent((current) => ({
      ...current,
      completedCourseIds: [],
    }));
    expect(first.undo()).toEqual({ kind: "refused" });
    expect(first.undo()).toEqual({ kind: "empty" });
    expect(state().completedCourseIds).toEqual([]);

    // A view setting another tab writes leaves the step undoable.
    first.recordStep(label("Select"), () =>
      first.updateCurrent((current) => ({
        ...current,
        selectedCourseIds: ["course-b"],
      })),
    );
    second.updateCurrent((current) => ({
      ...current,
      search: { ...current.search, query: "other tab" },
    }));
    expect(first.undo().kind).toBe("undone");
    expect(state().selectedCourseIds).toEqual(["course-a"]);
    expect(state().search.query).toBe("other tab");

    // A profile switch ends the history, because its steps belong to the profile that was open.
    first.recordStep(label("Select"), () =>
      first.updateCurrent((current) => ({
        ...current,
        selectedCourseIds: ["course-c"],
      })),
    );
    first.saveAsProfile("Second");
    first.switchProfile("default");
    expect(first.canUndo()).toBe(false);
    expect(first.undo()).toEqual({ kind: "empty" });
  });

  it("records no undo step when storage refuses the save", () => {
    const store = createBrowserStore(localStorage);
    const state = () =>
      store.getSnapshot().profiles[store.getSnapshot().currentProfileId].state;
    const before = structuredClone(state());

    const refused = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementationOnce(() => {
        throw new DOMException("QuotaExceededError", "QuotaExceededError");
      });
    expect(() =>
      store.recordStep(label("Select"), () =>
        store.updateCurrent((current) => ({
          ...current,
          selectedCourseIds: ["course-failed"],
        })),
      ),
    ).toThrow("QuotaExceededError");
    expect(state().selectedCourseIds).toEqual(before.selectedCourseIds);
    expect(store.canUndo()).toBe(false);
    expect(store.undo()).toEqual({ kind: "empty" });
    refused.mockRestore();

    // A later normal action still records and undoes exactly one step.
    store.recordStep(label("Select later"), () =>
      store.updateCurrent((current) => ({
        ...current,
        selectedCourseIds: ["course-later"],
      })),
    );
    expect(store.canUndo()).toBe(true);
    expect(store.undo().kind).toBe("undone");
    expect(state().selectedCourseIds).toEqual(before.selectedCourseIds);

    // A later step survives a whole-state replacement whose storage write is refused.
    store.recordStep(label("Select after restore"), () =>
      store.updateCurrent((current) => ({
        ...current,
        selectedCourseIds: ["course-restore"],
      })),
    );
    const snapshot = structuredClone(store.getSnapshot());
    const refusedRestore = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementationOnce(() => {
        throw new DOMException("QuotaExceededError", "QuotaExceededError");
      });
    expect(() => store.restoreState(snapshot)).toThrow("QuotaExceededError");
    expect(store.canUndo()).toBe(true);
    refusedRestore.mockRestore();
  });
});
