/** One catalogue read over the shared identity-gated read hook. */
import type { CatalogueReport } from "../../api/types";
import { cachedCatalogue, readCachedCatalogue } from "./catalogue";
import { useIdentityGatedRead } from "./useIdentityGatedRead";

/**
 * Return the one shared catalogue while `enabled`.
 *
 * The read runs once per identity, a canceled read is discarded, and a response of another
 * identity stays loading until the effect reads again under it.
 */
export function useCatalogueRead(enabled: boolean): {
  catalogue: CatalogueReport | null;
  loading: boolean;
  error: Error | null;
} {
  const { report, loading, error } = useIdentityGatedRead(
    cachedCatalogue,
    readCachedCatalogue,
    enabled,
  );
  return { catalogue: report, loading, error };
}
