/**
 * The in-memory undo history of one browser tab and the covered profile slice it compares and
 * restores.
 *
 * The covered slice is the profile data a user action changes as one unit: the shared course sets,
 * the prerequisite marks and exclusions, the custom basis, the whole structure and the waiting
 * plan. A view setting stays outside it, so an undo restores the plan and leaves a query, a list or
 * a language as they are. A step keeps the profile state before its action and the covered slice
 * its action left, and JSON equality between those slices decides whether an undo still applies.
 * The history lives only in this object, so a reload and a profile switch end it.
 */
import type { ImportedPlan } from "../features/imports/plan";
import type { StructureState } from "../features/structure/state";
import type { CourseId, DisplayLanguage, ProfileState } from "./types";

/** The number of covered actions one browser tab's history holds. */
export const UNDO_HISTORY_LIMIT = 10;

/** Build one localized description of a covered action, for its notice and its undone notice. */
export type UndoLabel = (language: DisplayLanguage) => string;

/** The profile fields one covered action may change. */
export type CoveredState = {
  selectedCourseIds: CourseId[];
  completedCourseIds: CourseId[];
  excludedCourseIds: CourseId[];
  completedNodeKeys: string[];
  excludedNodeKeys: string[];
  customCourseIds: string[] | null;
  customEdited: boolean;
  structure: StructureState;
  pendingPlanImport: ImportedPlan | null;
};

/** The outcome of one undo request, which carries the label of the step it restored. */
export type UndoResult =
  | { kind: "undone"; label: UndoLabel }
  | { kind: "refused" }
  | { kind: "empty" };

/** One recorded covered action: the state it started from, the slice it left and its label. */
export type UndoStep = {
  profileId: string;
  label: UndoLabel;
  before: ProfileState;
  after: CoveredState;
  /** Whether the step replaced the whole profile state, as an overwriting import does. */
  whole: boolean;
  /** Whether the step also restores the Discover list, mode and basis it opened. */
  view: boolean;
};

/** Project one profile state onto the covered slice. */
export function coveredState(state: ProfileState): CoveredState {
  return {
    selectedCourseIds: state.selectedCourseIds,
    completedCourseIds: state.completedCourseIds,
    excludedCourseIds: state.prerequisites.excludedCourseIds,
    completedNodeKeys: state.prerequisites.completedNodeKeys,
    excludedNodeKeys: state.prerequisites.excludedNodeKeys,
    customCourseIds: state.discover.customCourseIds,
    customEdited: state.discover.customEdited,
    structure: state.structure,
    pendingPlanImport: state.pendingPlanImport,
  };
}

/** Return whether two covered slices hold equal data. */
export function sameCoveredState(
  left: CoveredState,
  right: CoveredState,
): boolean {
  return canonicalJson(left) === canonicalJson(right);
}

/**
 * Return the JSON text of one value with every object's keys sorted.
 *
 * A stored envelope is validated on the way back in, and the validator builds its objects in its
 * own key order, so two equal slices can serialize differently. Sorting makes the comparison read
 * the data alone.
 */
function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value))
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
    .join(",")}}`;
}

/**
 * Return one profile state with the covered fields of an earlier state and every other field kept.
 *
 * The profile's current view settings survive an undo, so a query, a list, an expansion or a
 * language changed after the action stays as it is. A step that opened Discover also restores its
 * list, mode and basis, which are the view settings of that step.
 */
export function restoreCoveredState(
  state: ProfileState,
  before: ProfileState,
  view: boolean,
): ProfileState {
  return {
    ...state,
    selectedCourseIds: before.selectedCourseIds,
    completedCourseIds: before.completedCourseIds,
    prerequisites: {
      ...state.prerequisites,
      excludedCourseIds: before.prerequisites.excludedCourseIds,
      completedNodeKeys: before.prerequisites.completedNodeKeys,
      excludedNodeKeys: before.prerequisites.excludedNodeKeys,
    },
    discover: {
      ...state.discover,
      customCourseIds: before.discover.customCourseIds,
      customEdited: before.discover.customEdited,
      ...(view
        ? {
            basis: before.discover.basis,
            list: before.discover.list,
            mode: before.discover.mode,
          }
        : {}),
    },
    structure: before.structure,
    pendingPlanImport: before.pendingPlanImport,
  };
}

/** The bounded in-memory history of one browser tab, newest step last. */
export class ProfileHistory {
  #steps: UndoStep[] = [];
  #revision = 0;

  /** Return the newest step, or null when the history is empty. */
  newest(): UndoStep | null {
    const newest = this.#steps[this.#steps.length - 1];
    return newest ?? null;
  }

  /** Add one step, dropping the oldest beyond the limit. */
  push(step: UndoStep): void {
    this.#steps.push(step);
    const excess = this.#steps.length - UNDO_HISTORY_LIMIT;
    if (excess > 0) this.#steps.splice(0, excess);
    this.#revision += 1;
  }

  /** Remove and return the newest step, or null when the history is empty. */
  pop(): UndoStep | null {
    const step = this.#steps.pop() ?? null;
    if (step) this.#revision += 1;
    return step;
  }

  /** Remove every step. */
  clear(): void {
    this.#steps = [];
    this.#revision += 1;
  }

  /** Return the count of pushes, pops and clears this history has seen. */
  revision(): number {
    return this.#revision;
  }

  /** Set the covered slice the newest step left, which an unlabeled own write extends. */
  fold(after: CoveredState): void {
    const newest = this.newest();
    if (newest) newest.after = after;
  }
}
