/** Search control actions use the sole browser-store persistence path. */
import type { BrowserStore } from "../../state/store";
import type { SearchFilters } from "./filters";
import type { SearchSide } from "./state";

/** Store the search query in the current profile. */
export function setSearchQuery(store: BrowserStore, query: string): void {
  store.updateCurrent((state) => ({
    ...state,
    search: { ...state.search, query },
  }));
}

/** Store the search activity scope in the current profile. */
export function setSearchActiveOnly(
  store: BrowserStore,
  activeOnly: boolean,
): void {
  store.updateCurrent((state) => ({
    ...state,
    search: { ...state.search, activeOnly },
  }));
}

/** Store which search side is showing, writing nothing when it already shows that side. */
export function setSearchSide(store: BrowserStore, side: SearchSide): void {
  store.updateCurrent((state) =>
    state.search.side === side
      ? state
      : { ...state, search: { ...state.search, side } },
  );
}

/** Merge one patch into the stored search filter list. */
export function setSearchFilters(
  store: BrowserStore,
  patch: Partial<SearchFilters>,
): void {
  store.updateCurrent((state) => ({
    ...state,
    search: {
      ...state.search,
      filters: { ...state.search.filters, ...patch },
    },
  }));
}
