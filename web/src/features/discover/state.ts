/** Discover's profile-owned mode, basis and activity controls. */
import type { ModuleType } from "../../api/types";
/** Which course list supplies the discovery basis. */
export type DiscoveryBasis = "completed" | "selected" | "custom";
/** The basis choices in the order the switch shows them. */
export const DISCOVERY_BASES: readonly DiscoveryBasis[] = [
  "completed",
  "selected",
  "custom",
];
/** The Selected filter's choices in the order the switch shows them. */
export const DISCOVERY_SELECTED_FILTERS = [
  "any",
  "selected",
  "not_selected",
] as const;
/** Persistent discovery list, scope, basis and expansion controls. */
export type DiscoverState = {
  list: "next" | "recommended" | "recommended_modules";
  mode: "all" | "at_least_one";
  activeOnly: boolean;
  basis: DiscoveryBasis;
  /** Whether the course result is Selected, Not selected, or Any. */
  selectedFilter: (typeof DISCOVERY_SELECTED_FILTERS)[number];
  /** The custom basis list, or null before the first Custom choice. */
  customCourseIds: string[] | null;
  /** Whether the user edited the custom list by hand. */
  customEdited: boolean;
  /** The Type the Recommended modules list shows. `null` is Any. */
  moduleType: ModuleType | null;
  basisExpanded: boolean;
};
/** Build the initial discovery state. */
export const initialDiscoverState = (): DiscoverState => ({
  list: "recommended",
  mode: "all",
  activeOnly: true,
  basis: "completed",
  selectedFilter: "any",
  customCourseIds: null,
  customEdited: false,
  moduleType: "StudyModule",
  basisExpanded: false,
});
