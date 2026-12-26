/** Search's profile-owned persistent controls. */
import { initialSearchFilters, type SearchFilters } from "./filters";

/** The side of Search whose results are showing. */
export type SearchSide = "courses" | "modules";
/** Search's stored query, activity scope, filter list and the side whose results are showing. */
export type SearchState = {
  query: string;
  activeOnly: boolean;
  side: SearchSide;
  filters: SearchFilters;
};
/** Build the initial search state. */
export const initialSearchState = (): SearchState => ({
  query: "",
  activeOnly: true,
  side: "courses",
  filters: initialSearchFilters(),
});
