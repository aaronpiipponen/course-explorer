/** One transient Prerequisites covered answer for the Search pane's filter. */
import { useEffect, useState } from "react";
import { readPrerequisitesCovered } from "../../api/prerequisitesCovered";
import type { PrerequisitesCoveredRequest } from "../../api/types";
import { readCachedReport } from "../../app/cachedRead";
import { useReadCache } from "../../app/useReadCache";

type CoverageState = {
  key: string;
  groupIds: ReadonlySet<string> | null;
  loading: boolean;
  error: Error | null;
};

const NO_COVERAGE: CoverageState = {
  key: "",
  groupIds: null,
  loading: false,
  error: null,
};

/**
 * Read one coverage answer through the shared read cache while a request is active.
 *
 * While a different request loads, the last settled identities stay in place with `loading` set,
 * so the list the caller holds keeps its rows until the new answer or an error arrives. The answer
 * is stored in the shared read cache alone.
 */
export function usePrerequisitesCoverage(
  request: PrerequisitesCoveredRequest | null,
): {
  groupIds: ReadonlySet<string> | null;
  loading: boolean;
  error: Error | null;
} {
  const cache = useReadCache();
  const key =
    request === null
      ? null
      : JSON.stringify(["prerequisites-covered", request]);
  const [state, setState] = useState<CoverageState>(NO_COVERAGE);
  useEffect(() => {
    if (key === null || request === null) {
      setState(NO_COVERAGE);
      return;
    }
    const controller = new AbortController();
    // The last settled set stays in place while the new request loads, so the held rows stay mounted.
    setState((previous) => ({ ...previous, key, loading: true, error: null }));
    // The key is the request's JSON, so this closure's request is the one it names.
    readCachedReport(
      cache,
      key,
      (signal) => readPrerequisitesCovered(request, signal),
      controller.signal,
    ).then(
      (report) => {
        if (!controller.signal.aborted)
          setState({
            key,
            groupIds: new Set(report.group_ids),
            loading: false,
            error: null,
          });
      },
      (caught: unknown) => {
        if (!controller.signal.aborted)
          setState({
            key,
            groupIds: null,
            loading: false,
            error: caught instanceof Error ? caught : new Error(String(caught)),
          });
      },
    );
    return () => controller.abort();
  }, [cache, key]);
  if (key === null) return { groupIds: null, loading: false, error: null };
  return {
    groupIds: state.groupIds,
    loading: state.loading || state.key !== key,
    error: state.key === key ? state.error : null,
  };
}
