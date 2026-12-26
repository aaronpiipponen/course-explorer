/**
 * The validation boundary for the stored browser envelope, the typed profile and whole-state
 * files, and the pending study plan a profile holds.
 *
 * A supplied field is checked before it is used, and an unknown field is dropped.
 * An absent profile field reads from its default. A supplied structure requires its ordered
 * programme list and its per-group version selections. Validation checks shape and types rather
 * than catalogue membership. A course identity is accepted as the string it is.
 */
import { initialProfileState } from "./defaults";
import type {
  BrowserState,
  DisplayLanguage,
  Profile,
  ProfileState,
} from "./types";
import { initialCompareState } from "../features/compare/state";
import {
  DISCOVERY_SELECTED_FILTERS,
  initialDiscoverState,
} from "../features/discover/state";
import { initialPrerequisitesState } from "../features/prerequisites/state";
import { initialSearchFilters } from "../features/search/filters";
import type { SearchFilters } from "../features/search/filters";
import { initialSearchState } from "../features/search/state";
import {
  initialStructureState,
  type CourseHolder,
  type StructureChoices,
} from "../features/structure/state";
import { validateImportedPlan } from "../features/imports/plan";

const STATE_MESSAGE = "Saved browser profile state is invalid";
const PROFILE_MESSAGE = "Saved browser profile is invalid";
const ENVELOPE_MESSAGE = "Saved browser state is invalid";

const LANGUAGES = ["fi", "en"] as const;

type SliceKey =
  "search" | "compare" | "prerequisites" | "discover" | "structure";

function sliceMessage(key: SliceKey): string {
  return `Saved browser profile slice ${key} is invalid`;
}

function objectValue(value: unknown, message: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error(message);
  return value as Record<string, unknown>;
}

function stringField(value: unknown, message: string): string {
  if (typeof value !== "string") throw new Error(message);
  return value;
}

function booleanField(value: unknown, message: string): boolean {
  if (typeof value !== "boolean") throw new Error(message);
  return value;
}

function identity(value: unknown, message: string): string {
  if (typeof value !== "string" || value === "") throw new Error(message);
  return value;
}

function nullableIdentity(value: unknown, message: string): string | null {
  if (value === null) return null;
  return identity(value, message);
}

function literalField<T extends string>(
  value: unknown,
  allowed: readonly T[],
  message: string,
): T {
  if (typeof value !== "string" || !allowed.includes(value as T))
    throw new Error(message);
  return value as T;
}

function nullableLiteral<T extends string>(
  value: unknown,
  allowed: readonly T[],
  message: string,
): T | null {
  if (value === null) return null;
  return literalField(value, allowed, message);
}

function nullableNonNegativeNumber(
  value: unknown,
  message: string,
): number | null {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0)
    throw new Error(message);
  return value;
}

function nullablePositiveInteger(
  value: unknown,
  message: string,
): number | null {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0)
    throw new Error(message);
  return value;
}

function identityArray(value: unknown, message: string): string[] {
  if (!Array.isArray(value)) throw new Error(message);
  return value.map((item) => identity(item, message));
}

const GRAPH_BOX_KEY = /^s:.+:d:[0-9a-f]{24}$/;

/**
 * Validate one saved mark array and retain only keys in the graph-box format.
 *
 * Supplied values must be nonempty strings. A key in another format is dropped. Valid keys absent
 * from the drawing are saved and apply when the graph draws the box.
 */
function graphBoxKeyArray(value: unknown, message: string): string[] {
  return identityArray(value, message).filter((key) => GRAPH_BOX_KEY.test(key));
}

function uniqueIdentityArray(value: unknown, message: string): string[] {
  const ids = identityArray(value, message);
  if (new Set(ids).size !== ids.length) throw new Error(message);
  return ids;
}

const MODULE_TYPES = [
  "DegreeProgramme",
  "StudyModule",
  "GroupingModule",
] as const;

/**
 * Validate one stored search filter list, filling absent fields from the constructor.
 *
 * A credit pair whose minimum exceeds its maximum is rejected.
 */
function projectSearchFilters(value: unknown): SearchFilters {
  const message = sliceMessage("search");
  const saved = objectValue(value, message);
  const defaults = initialSearchFilters();
  const filters: SearchFilters = {
    hideCompleted:
      saved.hideCompleted === undefined
        ? defaults.hideCompleted
        : booleanField(saved.hideCompleted, message),
    hideSelected:
      saved.hideSelected === undefined
        ? defaults.hideSelected
        : booleanField(saved.hideSelected, message),
    courseCreditsMin:
      saved.courseCreditsMin === undefined
        ? defaults.courseCreditsMin
        : nullableNonNegativeNumber(saved.courseCreditsMin, message),
    courseCreditsMax:
      saved.courseCreditsMax === undefined
        ? defaults.courseCreditsMax
        : nullableNonNegativeNumber(saved.courseCreditsMax, message),
    courseAcademicYear:
      saved.courseAcademicYear === undefined
        ? defaults.courseAcademicYear
        : nullablePositiveInteger(saved.courseAcademicYear, message),
    prerequisitesCovered:
      saved.prerequisitesCovered === undefined
        ? defaults.prerequisitesCovered
        : literalField(
            saved.prerequisitesCovered,
            ["any", "partly", "all"] as const,
            message,
          ),
    prerequisitesBasis:
      saved.prerequisitesBasis === undefined
        ? defaults.prerequisitesBasis
        : literalField(
            saved.prerequisitesBasis,
            ["completed", "selected"] as const,
            message,
          ),
    moduleType:
      saved.moduleType === undefined
        ? defaults.moduleType
        : nullableLiteral(saved.moduleType, MODULE_TYPES, message),
    moduleCreditsMin:
      saved.moduleCreditsMin === undefined
        ? defaults.moduleCreditsMin
        : nullableNonNegativeNumber(saved.moduleCreditsMin, message),
    moduleCreditsMax:
      saved.moduleCreditsMax === undefined
        ? defaults.moduleCreditsMax
        : nullableNonNegativeNumber(saved.moduleCreditsMax, message),
    moduleAcademicYear:
      saved.moduleAcademicYear === undefined
        ? defaults.moduleAcademicYear
        : nullablePositiveInteger(saved.moduleAcademicYear, message),
  };
  if (
    filters.courseCreditsMin !== null &&
    filters.courseCreditsMax !== null &&
    filters.courseCreditsMin > filters.courseCreditsMax
  )
    throw new Error(message);
  if (
    filters.moduleCreditsMin !== null &&
    filters.moduleCreditsMax !== null &&
    filters.moduleCreditsMin > filters.moduleCreditsMax
  )
    throw new Error(message);
  return filters;
}

function projectSearch(value: unknown) {
  const message = sliceMessage("search");
  const saved = objectValue(value, message);
  const defaults = initialSearchState();
  return {
    query:
      saved.query === undefined
        ? defaults.query
        : stringField(saved.query, message),
    activeOnly:
      saved.activeOnly === undefined
        ? defaults.activeOnly
        : booleanField(saved.activeOnly, message),
    side:
      saved.side === undefined
        ? defaults.side
        : literalField(saved.side, ["courses", "modules"] as const, message),
    filters:
      saved.filters === undefined
        ? initialSearchFilters()
        : projectSearchFilters(saved.filters),
  };
}

function projectCompare(value: unknown) {
  const message = sliceMessage("compare");
  const saved = objectValue(value, message);
  const defaults = initialCompareState();
  let slots: [string | null, string | null] = [
    defaults.slots[0],
    defaults.slots[1],
  ];
  if (saved.slots !== undefined) {
    if (!Array.isArray(saved.slots) || saved.slots.length !== 2)
      throw new Error(message);
    const [first, second] = saved.slots;
    const left = nullableIdentity(first, message);
    const right = nullableIdentity(second, message);
    if (left !== null && left === right) throw new Error(message);
    slots = [left, right];
  }
  return {
    slots,
    pickerQuery:
      saved.pickerQuery === undefined
        ? defaults.pickerQuery
        : stringField(saved.pickerQuery, message),
    pickerActiveOnly:
      saved.pickerActiveOnly === undefined
        ? defaults.pickerActiveOnly
        : booleanField(saved.pickerActiveOnly, message),
  };
}

function projectPrerequisites(value: unknown) {
  const message = sliceMessage("prerequisites");
  const saved = objectValue(value, message);
  const defaults = initialPrerequisitesState();
  return {
    rootCourseId:
      saved.rootCourseId === undefined
        ? null
        : nullableIdentity(saved.rootCourseId, message),
    courseQuery:
      saved.courseQuery === undefined
        ? defaults.courseQuery
        : stringField(saved.courseQuery, message),
    includeRecommended:
      saved.includeRecommended === undefined
        ? defaults.includeRecommended
        : booleanField(saved.includeRecommended, message),
    includeInferred:
      saved.includeInferred === undefined
        ? defaults.includeInferred
        : booleanField(saved.includeInferred, message),
    activeOnly:
      saved.activeOnly === undefined
        ? defaults.activeOnly
        : booleanField(saved.activeOnly, message),
    basis:
      saved.basis === undefined
        ? defaults.basis
        : literalField(
            saved.basis,
            ["completed", "selected"] as const,
            message,
          ),
    excludedCourseIds:
      saved.excludedCourseIds === undefined
        ? []
        : identityArray(saved.excludedCourseIds, message),
    completedNodeKeys:
      saved.completedNodeKeys === undefined
        ? []
        : graphBoxKeyArray(saved.completedNodeKeys, message),
    excludedNodeKeys:
      saved.excludedNodeKeys === undefined
        ? []
        : graphBoxKeyArray(saved.excludedNodeKeys, message),
  };
}

function projectDiscover(value: unknown) {
  const message = sliceMessage("discover");
  const saved = objectValue(value, message);
  const defaults = initialDiscoverState();
  return {
    list:
      saved.list === undefined
        ? defaults.list
        : literalField(
            saved.list,
            ["next", "recommended", "recommended_modules"] as const,
            message,
          ),
    mode:
      saved.mode === undefined
        ? defaults.mode
        : literalField(saved.mode, ["all", "at_least_one"] as const, message),
    activeOnly:
      saved.activeOnly === undefined
        ? defaults.activeOnly
        : booleanField(saved.activeOnly, message),
    basis:
      saved.basis === undefined
        ? defaults.basis
        : literalField(
            saved.basis,
            ["completed", "selected", "custom"] as const,
            message,
          ),
    customCourseIds:
      saved.customCourseIds === undefined || saved.customCourseIds === null
        ? null
        : uniqueIdentityArray(saved.customCourseIds, message),
    selectedFilter:
      saved.selectedFilter === undefined
        ? defaults.selectedFilter
        : literalField(
            saved.selectedFilter,
            DISCOVERY_SELECTED_FILTERS,
            message,
          ),
    customEdited:
      saved.customEdited === undefined
        ? defaults.customEdited
        : booleanField(saved.customEdited, message),
    moduleType:
      saved.moduleType === undefined
        ? defaults.moduleType
        : saved.moduleType === null
          ? null
          : literalField(saved.moduleType, MODULE_TYPES, message),
    basisExpanded:
      saved.basisExpanded === undefined
        ? defaults.basisExpanded
        : booleanField(saved.basisExpanded, message),
  };
}

function choicesField(value: unknown, message: string): StructureChoices {
  const saved = objectValue(value, message);
  return Object.fromEntries(
    Object.entries(saved).map(([key, options]) => [
      identity(key, message),
      identityArray(options, message),
    ]),
  );
}

function placementsField(
  value: unknown,
  message: string,
): Record<string, string | null> {
  const saved = objectValue(value, message);
  return Object.fromEntries(
    Object.entries(saved).map(([key, target]) => [
      identity(key, message),
      nullableIdentity(target, message),
    ]),
  );
}

function moduleVersionsField(
  value: unknown,
  message: string,
): Record<string, string> {
  const saved = objectValue(value, message);
  return Object.fromEntries(
    Object.entries(saved).map(([key, version]) => [
      identity(key, message),
      identity(version, message),
    ]),
  );
}

/** Validate one stored course-holder map. */
function courseHoldersField(
  value: unknown,
  message: string,
): Record<string, CourseHolder> {
  const saved = objectValue(value, message);
  return Object.fromEntries(
    Object.entries(saved).map(([id, raw]) => {
      const holder = objectValue(raw, message);
      return [
        identity(id, message),
        {
          group_id: identity(holder.group_id, message),
          name_fi:
            holder.name_fi === null || holder.name_fi === undefined
              ? null
              : stringField(holder.name_fi, message),
          name_en:
            holder.name_en === null || holder.name_en === undefined
              ? null
              : stringField(holder.name_en, message),
        },
      ];
    }),
  );
}

function projectStructure(value: unknown) {
  const message = sliceMessage("structure");
  const saved = objectValue(value, message);
  return {
    // The ordered programme list is the structure's top-level identity and the per-group version
    // selections are required, so a supplied structure object without either is not a readable
    // structure.
    programmeGroupIds: uniqueIdentityArray(saved.programmeGroupIds, message),
    choices:
      saved.choices === undefined ? {} : choicesField(saved.choices, message),
    coursePlacements:
      saved.coursePlacements === undefined
        ? {}
        : placementsField(saved.coursePlacements, message),
    modulePlacements:
      saved.modulePlacements === undefined
        ? {}
        : placementsField(saved.modulePlacements, message),
    moduleVersions: moduleVersionsField(saved.moduleVersions, message),
    courseHolders:
      saved.courseHolders === undefined
        ? {}
        : saved.courseHolders === null
          ? null
          : courseHoldersField(saved.courseHolders, message),
    courseOrder:
      saved.courseOrder === undefined
        ? []
        : uniqueIdentityArray(saved.courseOrder, message),
  };
}

/**
 * Validate one profile state, filling absent profile fields from their defaults.
 *
 * A supplied structure requires its ordered programme list and its per-group version selections.
 * Unknown fields are dropped.
 */
function validateProfileState(value: unknown): ProfileState {
  const saved = objectValue(value, STATE_MESSAGE);
  const defaults = initialProfileState();
  const selectedCourseIds =
    saved.selectedCourseIds === undefined
      ? []
      : uniqueIdentityArray(saved.selectedCourseIds, STATE_MESSAGE);
  const completedCourseIds =
    saved.completedCourseIds === undefined
      ? []
      : uniqueIdentityArray(saved.completedCourseIds, STATE_MESSAGE);
  for (const id of completedCourseIds)
    if (!selectedCourseIds.includes(id)) throw new Error(STATE_MESSAGE);
  return {
    language:
      saved.language === undefined
        ? defaults.language
        : literalField<DisplayLanguage>(
            saved.language,
            LANGUAGES,
            STATE_MESSAGE,
          ),
    selectedCourseIds,
    completedCourseIds,
    search:
      saved.search === undefined
        ? initialSearchState()
        : projectSearch(saved.search),
    compare:
      saved.compare === undefined
        ? initialCompareState()
        : projectCompare(saved.compare),
    prerequisites:
      saved.prerequisites === undefined
        ? initialPrerequisitesState()
        : projectPrerequisites(saved.prerequisites),
    discover:
      saved.discover === undefined
        ? initialDiscoverState()
        : projectDiscover(saved.discover),
    structure:
      saved.structure === undefined
        ? initialStructureState()
        : projectStructure(saved.structure),
    pendingPlanImport:
      saved.pendingPlanImport === undefined || saved.pendingPlanImport === null
        ? null
        : validateImportedPlan(saved.pendingPlanImport),
  };
}

/** Reject a profile whose name is not a string, is blank, or carries surrounding whitespace. */
export function validateProfile(value: unknown): Profile {
  const saved = objectValue(value, PROFILE_MESSAGE);
  if (
    typeof saved.name !== "string" ||
    saved.name.trim() === "" ||
    saved.name !== saved.name.trim()
  )
    throw new Error(PROFILE_MESSAGE);
  return { name: saved.name, state: validateProfileState(saved.state) };
}

/**
 * Validate one stored envelope of schema version 3.
 *
 * Every profile is validated, the current profile must exist, and profile names must be unique.
 */
export function validateBrowserState(value: unknown): BrowserState {
  const saved = objectValue(value, ENVELOPE_MESSAGE);
  if (saved.schemaVersion !== 3)
    throw new Error("Unsupported saved browser state schema");
  if (
    typeof saved.currentProfileId !== "string" ||
    saved.currentProfileId === "" ||
    !saved.profiles ||
    typeof saved.profiles !== "object" ||
    Array.isArray(saved.profiles)
  )
    throw new Error("Saved browser state has no current profile");
  const profiles = Object.fromEntries(
    Object.entries(saved.profiles as Record<string, unknown>).map(
      ([id, profile]) => [
        identity(id, PROFILE_MESSAGE),
        validateProfile(profile),
      ],
    ),
  );
  const ids = Object.keys(profiles);
  if (ids.length === 0 || !Object.hasOwn(profiles, saved.currentProfileId))
    throw new Error("Saved browser state has no current profile");
  const names = new Set(ids.map((id) => profiles[id].name));
  if (names.size !== ids.length) throw new Error(ENVELOPE_MESSAGE);
  return {
    schemaVersion: 3,
    currentProfileId: saved.currentProfileId,
    profiles,
  };
}
