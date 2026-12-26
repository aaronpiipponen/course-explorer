/** One identity-gated read lifecycle shared by the catalogue readers. */
import { useEffect, useState } from "react";
import type { ReadCache } from "../../app/readCache";
import { useReadCache } from "../../app/useReadCache";

type ReadState<T> = {
  identity: string;
  report: T | null;
  loading: boolean;
  error: Error | null;
};

/**
 * Return one identity-gated report while `enabled`.
 *
 * The read runs once per identity, a canceled read is discarded, and a response of another
 * identity stays loading until the effect reads again under it. A synchronous cache hit returns
 * the report without waiting for the effect. A non-Error rejection becomes an Error carrying its
 * string form.
 */
export function useIdentityGatedRead<T extends { dataset_identity: string }>(
  cached: (cache: ReadCache) => T | null,
  read: (cache: ReadCache) => Promise<T>,
  enabled: boolean,
): { report: T | null; loading: boolean; error: Error | null } {
  const cache = useReadCache();
  const identity = cache.getDatasetIdentity();
  const [state, setState] = useState<ReadState<T>>({
    identity,
    report: null,
    loading: false,
    error: null,
  });
  useEffect(() => {
    if (!enabled) {
      setState({ identity, report: null, loading: false, error: null });
      return;
    }
    let cancelled = false;
    setState({ identity, report: null, loading: true, error: null });
    read(cache).then(
      (report) => {
        if (!cancelled)
          setState({
            identity: report.dataset_identity,
            report,
            loading: false,
            error: null,
          });
      },
      (caught: unknown) => {
        if (!cancelled)
          setState({
            identity,
            report: null,
            loading: false,
            error: caught instanceof Error ? caught : new Error(String(caught)),
          });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [cache, enabled, identity, read]);
  if (!enabled) return { report: null, loading: false, error: null };
  const hit = cached(cache);
  if (hit !== null) return { report: hit, loading: false, error: null };
  if (state.identity !== identity)
    return { report: null, loading: true, error: null };
  if (state.error || state.loading || !state.report)
    return { report: null, loading: state.loading, error: state.error };
  return { report: state.report, loading: false, error: null };
}
