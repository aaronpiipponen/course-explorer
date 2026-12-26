/**
 * One localStorage-backed live-profile envelope whose mutations re-read the stored value,
 * apply their change to it and write before publishing, with the undo history of this browser tab.
 */
import { initialBrowserState, initialProfileState } from "./defaults";
import {
  coveredState,
  ProfileHistory,
  restoreCoveredState,
  sameCoveredState,
  type UndoLabel,
  type UndoResult,
} from "./history";
import type {
  BrowserImport,
  BrowserProfileFile,
  BrowserState,
  BrowserStateFile,
  Profile,
  ProfileState,
} from "./types";
import { validateBrowserState, validateProfile } from "./validation";

/** Storage key for the browser state envelope. */
export const BROWSER_STORAGE_KEY = "course-explorer";

/** One open group of writes that one covered action makes, exactly one step. */
type StepGroup = {
  label: UndoLabel;
  whole: boolean;
  view: boolean;
  /** The state of the profile the group's first write changes, read before that write. */
  before: ProfileState | null;
  wrote: boolean;
};

/** Return `base`, or its first free numbered variant, among the names already taken. */
export function availableProfileName(
  base: string,
  taken: ReadonlySet<string>,
): string {
  const trimmed = base.trim();
  let name = trimmed;
  for (let index = 2; taken.has(name); index += 1) name = `${trimmed} ${index}`;
  return name;
}

/** Live browser store that re-reads, validates and publishes profile mutations. */
export class BrowserStore {
  #storage: Storage;
  #snapshot: BrowserState;
  #listeners = new Set<() => void>();
  #history = new ProfileHistory();
  #group: StepGroup | null = null;
  /** Whether the running write is an undo's own restore, which extends no step. */
  #undoing = false;
  /** The exact text this tab last wrote, which equals the serialized live snapshot. */
  #lastWritten: string | null = null;

  constructor(storage: Storage, snapshot: BrowserState) {
    this.#storage = storage;
    this.#snapshot = snapshot;
  }

  getSnapshot = (): BrowserState => this.#snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  updateCurrent(update: (state: ProfileState) => ProfileState): void {
    this.#commit((latest) => {
      const current = latest.profiles[latest.currentProfileId];
      if (!current) throw new Error("Current browser profile is unavailable");
      const updated = update(current.state);
      if (updated === current.state) return latest;
      return {
        ...latest,
        profiles: {
          ...latest.profiles,
          [latest.currentProfileId]: { ...current, state: updated },
        },
      };
    });
  }

  switchProfile(id: string): void {
    this.#commit((latest) => {
      if (!latest.profiles[id])
        throw new Error("Browser profile is unavailable");
      if (id === latest.currentProfileId) return latest;
      return { ...latest, currentProfileId: id };
    });
  }

  /** Create a profile from the initial state with the open profile's language, named after `base` or its first free number, and make it current. */
  createEmptyProfile(base: string): void {
    this.#commit((latest) => {
      const taken = new Set(
        Object.values(latest.profiles).map((profile) => profile.name),
      );
      return this.#withNewProfile(latest, availableProfileName(base, taken), {
        ...initialProfileState(),
        language: latest.profiles[latest.currentProfileId].state.language,
      });
    });
  }

  saveAsProfile(name: string): void {
    this.#commit((latest) => {
      const current = latest.profiles[latest.currentProfileId];
      if (!current) throw new Error("Current browser profile is unavailable");
      return this.#withNewProfile(latest, name, current.state);
    });
  }

  deleteProfile(id: string): void {
    this.#commit((latest) => {
      if (!latest.profiles[id])
        throw new Error("Browser profile is unavailable");
      const profiles = { ...latest.profiles };
      delete profiles[id];
      const [first] = Object.keys(profiles);
      if (first === undefined)
        throw new Error("The last browser profile cannot be deleted");
      return {
        ...latest,
        currentProfileId:
          id === latest.currentProfileId ? first : latest.currentProfileId,
        profiles,
      };
    });
  }

  renameProfile(id: string, name: string): void {
    this.#commit((latest) => {
      const profile = latest.profiles[id];
      if (!profile) throw new Error("Browser profile is unavailable");
      const trimmed = name.trim();
      if (!trimmed) throw new Error("Profile name cannot be empty");
      if (profile.name === trimmed) return latest;
      if (
        Object.entries(latest.profiles).some(
          ([otherId, other]) => otherId !== id && other.name === trimmed,
        )
      )
        throw new Error("A profile with that name already exists");
      return {
        ...latest,
        profiles: { ...latest.profiles, [id]: { ...profile, name: trimmed } },
      };
    });
  }

  /**
   * Adopt the stored envelope as the live snapshot. Reading another tab's write and an
   * absent key both land here, and an equal value keeps the current snapshot references.
   */
  refreshFromStorage(): BrowserState {
    const latest = readBrowserState(this.#storage);
    this.#adopt(latest);
    return this.#snapshot;
  }

  /** Return a profile file for one stored profile, read from the stored envelope. */
  exportProfile(id: string, site: string): BrowserProfileFile {
    const snapshot = this.refreshFromStorage();
    const profile = snapshot.profiles[id];
    if (!profile) throw new Error("Browser profile is unavailable");
    return {
      type: "course-explorer/profile/4",
      site,
      profile: structuredClone(profile),
    };
  }

  /** Return a whole-state file that holds the stored envelope text as it is. */
  exportState(site: string): BrowserStateFile {
    return exportSavedBrowserData(this.#storage, site);
  }

  /** Add an imported profile as a new current profile. A duplicate or blank name is refused. */
  importProfile(profile: Profile): void {
    this.#commit((latest) =>
      this.#withNewProfile(
        latest,
        profile.name,
        withUnknownHolders(profile.state),
      ),
    );
  }

  /** Replace one saved profile's state with imported data, make it current, and record one step. */
  overwriteProfile(id: string, state: ProfileState, label: UndoLabel): void {
    this.recordStep(
      label,
      () =>
        this.#commit((latest) => {
          const profile = latest.profiles[id];
          if (!profile) throw new Error("Browser profile is unavailable");
          return {
            ...latest,
            currentProfileId: id,
            profiles: {
              ...latest.profiles,
              [id]: {
                name: profile.name,
                state: withUnknownHolders(structuredClone(state)),
              },
            },
          };
        }, id),
      { whole: true },
    );
  }

  /** Replace every stored profile with one imported envelope and publish it. */
  restoreState(state: BrowserState): void {
    this.#write({
      ...state,
      profiles: Object.fromEntries(
        Object.entries(state.profiles).map(([id, profile]) => [
          id,
          { ...profile, state: withUnknownHolders(profile.state) },
        ]),
      ),
    });
  }

  /** Replace every stored profile with the initial envelope and publish it. */
  resetSavedData(): void {
    this.#write(initialBrowserState());
  }

  /**
   * Run one covered action and record its writes as exactly one undo step.
   *
   * A nested call joins the open group instead of opening a second one, so one user action records
   * one step however many writes it makes. The step's earlier state is the profile state the
   * group's first write changes, read from the stored envelope at that moment, and its later state
   * is the covered slice the writes left. A group that writes nothing records nothing.
   */
  recordStep<T>(
    label: UndoLabel,
    run: () => T,
    options: { whole?: boolean; discoverView?: boolean } = {},
  ): T {
    if (this.#group) return run();
    const group: StepGroup = {
      label,
      whole: options.whole ?? false,
      view: options.discoverView ?? false,
      before: null,
      wrote: false,
    };
    this.#group = group;
    try {
      return run();
    } finally {
      this.#closeGroup(group);
    }
  }

  /** Return whether a covered action is waiting in this tab's history. */
  canUndo(): boolean {
    return this.#history.newest() !== null;
  }

  /** Return the count of steps pushed, undone and cleared since this store was created. */
  historyRevision(): number {
    return this.#history.revision();
  }

  /**
   * Undo the newest covered action, or refuse when the stored profile moved on.
   *
   * The stored open profile is compared with the covered slice the action left. A profile that
   * another tab changed, or a profile that is not the open one, refuses the undo and clears the
   * history, so no earlier state ever replaces a newer one. A matching profile takes the earlier
   * state through the ordinary commit: a whole-state step replaces the profile's state and any
   * other step replaces the covered fields alone, so a view setting changed since stays as it is.
   */
  undo(): UndoResult {
    const step = this.#history.newest();
    if (!step) return { kind: "empty" };
    let undone = false;
    this.#undoing = true;
    try {
      this.#commit((latest) => {
        const profile = latest.profiles[latest.currentProfileId];
        if (
          latest.currentProfileId !== step.profileId ||
          !profile ||
          !sameCoveredState(coveredState(profile.state), step.after)
        )
          return latest;
        undone = true;
        return {
          ...latest,
          profiles: {
            ...latest.profiles,
            [latest.currentProfileId]: {
              ...profile,
              state: step.whole
                ? step.before
                : restoreCoveredState(profile.state, step.before, step.view),
            },
          },
        };
      });
    } finally {
      this.#undoing = false;
    }
    if (undone) {
      this.#history.pop();
      this.#changed();
      return { kind: "undone", label: step.label };
    }
    this.#history.clear();
    this.#changed();
    return { kind: "refused" };
  }

  #closeGroup(group: StepGroup): void {
    if (this.#group === group) this.#group = null;
    if (!group.wrote || group.before === null) return;
    const snapshot = this.#snapshot;
    const profile = snapshot.profiles[snapshot.currentProfileId];
    if (!profile) return;
    const newest = this.#history.newest();
    if (
      newest &&
      (newest.profileId !== snapshot.currentProfileId ||
        !sameCoveredState(newest.after, coveredState(group.before)))
    )
      this.#history.clear();
    this.#history.push({
      profileId: snapshot.currentProfileId,
      label: group.label,
      before: group.before,
      after: coveredState(profile.state),
      whole: group.whole,
      view: group.view,
    });
    this.#changed();
  }

  /** Notify the listeners after a change that leaves the envelope as it is. */
  #changed(): void {
    this.#listeners.forEach((listener) => listener());
  }

  #withNewProfile(
    latest: BrowserState,
    name: string,
    state: ProfileState,
  ): BrowserState {
    const trimmed = name.trim();
    if (!trimmed) throw new Error("Profile name cannot be empty");
    if (
      Object.values(latest.profiles).some((profile) => profile.name === trimmed)
    )
      throw new Error("A profile with that name already exists");
    const id = `profile-${crypto.getRandomValues(new Uint32Array(4)).join("-")}`;
    return {
      ...latest,
      currentProfileId: id,
      profiles: {
        ...latest.profiles,
        [id]: { name: trimmed, state: structuredClone(state) },
      },
    };
  }

  #commit(update: (latest: BrowserState) => BrowserState, id?: string): void {
    const raw = this.#storage.getItem(BROWSER_STORAGE_KEY);
    // The stored text this tab wrote last is the live snapshot, so it needs no parse or validation.
    // Any other stored text is read and compared with the snapshot.
    let latest = this.#snapshot;
    if (raw === null || raw !== this.#lastWritten) {
      const stored = readBrowserState(this.#storage);
      // An equal stored envelope hands the callback the live snapshot, so a local change keeps
      // every other slice's references. A differing one carries another tab's write.
      latest =
        JSON.stringify(stored) === JSON.stringify(this.#snapshot)
          ? this.#snapshot
          : stored;
    }
    // The open step's earlier state is the profile it changes, read from the stored envelope
    // before its first write lands.
    const group = this.#group;
    if (group && group.before === null) {
      const target = latest.profiles[id ?? latest.currentProfileId];
      if (target) group.before = target.state;
    }
    const next = update(latest);
    if (next === latest) {
      this.#adopt(latest);
      return;
    }
    this.#write(next, latest);
    if (group) group.wrote = true;
  }

  #write(next: BrowserState, previous?: BrowserState): void {
    const before = previous ?? this.#snapshot;
    const openGroup = this.#group;
    const text = JSON.stringify(next);
    this.#storage.setItem(BROWSER_STORAGE_KEY, text);
    this.#lastWritten = text;
    this.#snapshot = next;
    if (
      previous === undefined ||
      before.currentProfileId !== next.currentProfileId
    ) {
      // A whole saved-data replacement, a switch, a creation, an import as a new profile or a
      // deletion of the open profile ends the tab's history, because its steps belong to the
      // profile that was open.
      this.#history.clear();
    } else if (!openGroup && !this.#undoing) {
      // An own unlabeled change, such as a derived holder map, extends the newest step instead of
      // making a later undo refuse, while an adopted other-tab change never does.
      const newest = this.#history.newest();
      const profile = next.profiles[next.currentProfileId];
      if (
        newest &&
        profile &&
        newest.profileId === next.currentProfileId &&
        before.profiles[next.currentProfileId] !== undefined &&
        sameCoveredState(
          coveredState(before.profiles[next.currentProfileId].state),
          newest.after,
        )
      )
        this.#history.fold(coveredState(profile.state));
    }
    this.#listeners.forEach((listener) => listener());
  }

  #adopt(latest: BrowserState): void {
    if (JSON.stringify(latest) === JSON.stringify(this.#snapshot)) return;
    // Another tab's switch ends this tab's history as well, because its steps belong to the
    // profile that was open here.
    if (latest.currentProfileId !== this.#snapshot.currentProfileId)
      this.#history.clear();
    // The adopted value differs from the last text this tab wrote.
    this.#lastWritten = null;
    this.#snapshot = latest;
    this.#listeners.forEach((listener) => listener());
  }
}

/** Return the profile state with its course holders marked unknown until the structure session computes them. */
function withUnknownHolders(state: ProfileState): ProfileState {
  return {
    ...state,
    structure: { ...state.structure, courseHolders: null },
  };
}

function readBrowserState(storage: Storage): BrowserState {
  const raw = storage.getItem(BROWSER_STORAGE_KEY);
  if (raw === null) return initialBrowserState();
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("Saved browser state is invalid");
  }
  return validateBrowserState(value);
}

/** Build the first-visit envelope through the explicit reset writer. */
export function resetBrowserStore(storage: Storage): BrowserStore {
  const store = new BrowserStore(storage, initialBrowserState());
  store.resetSavedData();
  return store;
}

/** Create a browser store from saved data or the initial envelope. */
export function createBrowserStore(storage: Storage): BrowserStore {
  if (storage.getItem(BROWSER_STORAGE_KEY) === null)
    return resetBrowserStore(storage);
  return new BrowserStore(storage, readBrowserState(storage));
}

/** Wrap the stored envelope text unchanged, so unreadable data can leave the browser. */
export function exportSavedBrowserData(
  storage: Storage,
  site: string,
): BrowserStateFile {
  const data = storage.getItem(BROWSER_STORAGE_KEY);
  if (data === null) throw new Error("There is no saved data to export");
  return { type: "course-explorer/state/4", site, data };
}

/** Return the file's site when it is a nonempty string. */
function importSite(file: Record<string, unknown>): string {
  if (typeof file.site !== "string" || file.site === "")
    throw new Error("Invalid import file");
  return file.site;
}

/** Dispatch one imported profile or whole-state file on its `type` field and validate its payload. */
export function parseBrowserImport(text: string, site: string): BrowserImport {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error("Invalid import file");
  }
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid import file");
  const file = value as Record<string, unknown>;
  if (
    file.type === "course-explorer/profile/4" ||
    file.type === "course-explorer/state/4"
  ) {
    const fileSite = importSite(file);
    if (fileSite !== site) throw new Error("This file belongs to another site");
    if (file.type === "course-explorer/profile/4")
      return {
        type: "course-explorer/profile/4",
        site: fileSite,
        profile: validateProfile(file.profile),
      };
    if (typeof file.data !== "string") throw new Error("Invalid import file");
    let data: unknown;
    try {
      data = JSON.parse(file.data);
    } catch {
      throw new Error("Invalid import file");
    }
    return {
      type: "course-explorer/state/4",
      site: fileSite,
      state: validateBrowserState(data),
    };
  }
  if (typeof file.type === "string") throw new Error("Unsupported file type");
  throw new Error("Invalid import file");
}
