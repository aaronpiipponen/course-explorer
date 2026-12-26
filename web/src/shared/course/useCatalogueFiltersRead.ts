/** One filter-options read over the shared identity-gated read hook. */
import type { CatalogueFilterOptions } from "../../api/types";
import {
  cachedCatalogueFilters,
  readCachedCatalogueFilters,
} from "./catalogue";
import { useIdentityGatedRead } from "./useIdentityGatedRead";

/** Return the filter options while `enabled`, reading them once per dataset identity. */
export function useCatalogueFiltersRead(enabled: boolean): {
  options: CatalogueFilterOptions | null;
  loading: boolean;
  error: Error | null;
} {
  const { report, loading, error } = useIdentityGatedRead(
    cachedCatalogueFilters,
    readCachedCatalogueFilters,
    enabled,
  );
  return { options: report?.filter_options ?? null, loading, error };
}
