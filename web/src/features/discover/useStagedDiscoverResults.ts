/** One staged Discover report that lowers while a new answer is calculated. */
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ModuleType,
  NextCoursesReport,
  RecommendedModule,
  SimilarityRecommendation,
} from "../../api/types";
import { useReducedMotion } from "../../shared/useReducedMotion";
import type { DiscoverState } from "./state";

/** The report fields one Discover list and its filters render together. */
export type StagedDiscoverResults = {
  /** The report request these values answer. */
  requestKey: string;
  list: DiscoverState["list"];
  next: NextCoursesReport | null;
  similarity: readonly SimilarityRecommendation[];
  modules: readonly RecommendedModule[];
  selectedFilter: DiscoverState["selectedFilter"];
  activeOnly: DiscoverState["activeOnly"];
  moduleType: ModuleType | null;
};

/** The time the old report stays lowered while a replacement is prepared. */
export const LEAVE_MS = 180;

/**
 * Hold the visible Discover report until its replacement is ready.
 *
 * A request change lowers and dims the held report while the new answer loads. A local filter
 * change lowers it for one short beat. The replacement then mounts in the lowered state and rises
 * back. `DiscoverPane` keys `DiscoverResults` on the committed staged view's request key, selected
 * filter and module type, so a changed key remounts the results and a new report under the same
 * request key updates the rows without remounting. The Selected filter reads the live selected set
 * from `DiscoverPane` instead of this staged view, so selecting a course narrows the rows without a
 * request or staged commit. With reduced motion the new report commits at once.
 */
export function useStagedDiscoverResults(
  live: StagedDiscoverResults,
  {
    loading,
    requestedList,
  }: { loading: boolean; requestedList: DiscoverState["list"] },
): { view: StagedDiscoverResults; leaving: boolean } {
  const [view, setView] = useState(live);
  const [leaving, setLeaving] = useState(false);
  const reducedMotion = useReducedMotion();
  const liveRef = useRef(live);
  liveRef.current = live;
  const readyRef = useRef({ loading, requestedList });
  readyRef.current = { loading, requestedList };
  const localTimer = useRef<number | null>(null);
  const settleTimer = useRef<number | null>(null);
  const waitingServer = useRef(false);
  const settled = useRef(true);

  const commit = useCallback(() => {
    if (localTimer.current !== null) {
      window.clearTimeout(localTimer.current);
      localTimer.current = null;
    }
    if (settleTimer.current !== null) {
      window.clearTimeout(settleTimer.current);
      settleTimer.current = null;
    }
    waitingServer.current = false;
    settled.current = true;
    setView(liveRef.current);
    setLeaving(false);
  }, []);

  const finishIfReady = useCallback(() => {
    if (!waitingServer.current || !settled.current) return;
    if (readyRef.current.loading) return;
    if (readyRef.current.requestedList !== liveRef.current.list) return;
    commit();
  }, [commit]);

  useEffect(() => {
    const serverChanged =
      view.requestKey !== live.requestKey ||
      view.list !== live.list ||
      view.next !== live.next ||
      view.similarity !== live.similarity ||
      view.modules !== live.modules;
    const localChanged =
      view.selectedFilter !== live.selectedFilter ||
      view.moduleType !== live.moduleType;
    if (!serverChanged && !localChanged) return;
    if (reducedMotion) {
      commit();
      return;
    }
    setLeaving(true);
    if (serverChanged) {
      if (!waitingServer.current) {
        waitingServer.current = true;
        settled.current = false;
        if (localTimer.current !== null) {
          window.clearTimeout(localTimer.current);
          localTimer.current = null;
        }
        settleTimer.current = window.setTimeout(() => {
          settleTimer.current = null;
          settled.current = true;
          finishIfReady();
        }, LEAVE_MS);
      }
      return;
    }
    if (waitingServer.current) return;
    if (localTimer.current !== null) window.clearTimeout(localTimer.current);
    localTimer.current = window.setTimeout(() => {
      localTimer.current = null;
      commit();
    }, LEAVE_MS);
  }, [live, view, commit, finishIfReady, reducedMotion]);

  useEffect(() => {
    finishIfReady();
  }, [loading, requestedList, live.list, finishIfReady]);

  useEffect(
    () => () => {
      if (localTimer.current !== null) window.clearTimeout(localTimer.current);
      if (settleTimer.current !== null)
        window.clearTimeout(settleTimer.current);
    },
    [],
  );

  return {
    view: reducedMotion ? live : view,
    leaving: reducedMotion ? false : leaving,
  };
}
