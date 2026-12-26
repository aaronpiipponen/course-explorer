/** One keyed, cancelable request to the selected discovery endpoint. */
import { useEffect, useState } from "react";
import { readCachedReport } from "../../app/cachedRead";
import { useDiscoveryCache } from "../../app/useDiscoveryCache";
import {
  readNextCourses,
  readRecommendations,
  readRecommendedModules,
} from "../../api/discovery";
import type {
  DiscoveryRequest,
  NextCoursesReport,
  RecommendationsRequest,
  RecommendedModule,
  RecommendedModulesRequest,
  SimilarityRecommendation,
} from "../../api/types";
import type { DiscoverState } from "./state";

/** Stable empty answers, so a pane without a basis does not change identity every render. */
const NO_SIMILARITY: readonly SimilarityRecommendation[] = [];
const NO_MODULES: readonly RecommendedModule[] = [];

/** One held discovery answer, with the list its data belongs to and the key it answers. */
type HeldResult = {
  key: string;
  list: DiscoverState["list"];
  next: NextCoursesReport | null;
  similarity: readonly SimilarityRecommendation[];
  modules: readonly RecommendedModule[];
  loading: boolean;
  error: Error | null;
};

/**
 * Read and cache the selected discovery report.
 *
 * While a new request loads, the previous answer stays in the result with `loading` set, so the
 * caller keeps showing it until the new answer or an error arrives. `list` names the list that
 * answer belongs to, which can differ from the requested list until the new answer arrives.
 */
export function useDiscovery(
  list: DiscoverState["list"],
  request: DiscoveryRequest,
  recommendationsRequest: RecommendationsRequest,
  hasBasis: boolean,
): {
  list: DiscoverState["list"];
  next: NextCoursesReport | null;
  similarity: readonly SimilarityRecommendation[];
  modules: readonly RecommendedModule[];
  loading: boolean;
  error: Error | null;
} {
  const cache = useDiscoveryCache();
  const keyPayload = list === "next" ? request : recommendationsRequest;
  const key = JSON.stringify([list, keyPayload]);
  const [result, setResult] = useState<HeldResult>({
    key,
    list,
    next: null,
    similarity: [],
    modules: [],
    loading: hasBasis,
    error: null,
  });

  useEffect(() => {
    const [currentList, currentRequest] = JSON.parse(key) as [
      DiscoverState["list"],
      DiscoveryRequest | RecommendationsRequest | RecommendedModulesRequest,
    ];
    if (!hasBasis) {
      setResult({
        key,
        list: currentList,
        next: null,
        similarity: [],
        modules: [],
        loading: false,
        error: null,
      });
      return;
    }
    const controller = new AbortController();
    setResult((previous) => ({ ...previous, loading: true, error: null }));
    const pending =
      currentList === "next"
        ? readCachedReport(
            cache,
            key,
            (signal) =>
              readNextCourses(currentRequest as DiscoveryRequest, signal),
            controller.signal,
          ).then((next) => ({
            next,
            similarity: [],
            modules: [],
          }))
        : currentList === "recommended"
          ? readCachedReport(
              cache,
              key,
              (signal) =>
                readRecommendations(
                  currentRequest as RecommendationsRequest,
                  signal,
                ),
              controller.signal,
            ).then((report) => ({
              next: null,
              similarity: report.similarity_results,
              modules: [],
            }))
          : readCachedReport(
              cache,
              key,
              (signal) =>
                readRecommendedModules(
                  currentRequest as RecommendedModulesRequest,
                  signal,
                ),
              controller.signal,
            ).then((report) => ({
              next: null,
              similarity: [],
              modules: report.results,
            }));
    pending.then(
      ({ next, similarity, modules }) => {
        if (!controller.signal.aborted)
          setResult({
            key,
            list: currentList,
            next,
            similarity,
            modules,
            loading: false,
            error: null,
          });
      },
      (caught: unknown) => {
        if (!controller.signal.aborted)
          setResult({
            key,
            list: currentList,
            next: null,
            similarity: [],
            modules: [],
            loading: false,
            error: caught instanceof Error ? caught : new Error(String(caught)),
          });
      },
    );
    return () => controller.abort();
  }, [cache, hasBasis, key]);

  if (!hasBasis)
    return {
      list,
      next: null,
      similarity: NO_SIMILARITY,
      modules: NO_MODULES,
      loading: false,
      error: null,
    };
  return {
    list: result.list,
    next: result.next,
    similarity: result.similarity,
    modules: result.modules,
    loading: result.loading || result.key !== key,
    error: result.key === key ? result.error : null,
  };
}
