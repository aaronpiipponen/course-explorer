/**
 * Explicit transient search sessions for the two search sides.
 *
 * Each side keeps its own submitted request and its held report, and one effect per side reads a
 * submitted request through the shared read cache. The showing side selects which held report the
 * tab presents, so flipping the switch sends no request.
 */
import { useEffect, useMemo, useState } from "react";
import { readCachedReport } from "../../app/cachedRead";
import { useReadCache } from "../../app/useReadCache";
import type {
  ModuleSearchReport,
  ModuleSearchRequest,
  SearchRequest,
  UnifiedSearchReport,
} from "../../api/types";
import { searchCourses, searchModules } from "../../api/search";
import { useProfileSelector } from "../../state/useProfileSelector";

/** The held report of the side the tab is showing. */
export type SearchSideReport =
  | { side: "courses"; report: UnifiedSearchReport }
  | { side: "modules"; report: ModuleSearchReport };

/** One side's submitted request and the report its read settled on. */
type HeldReports<Request, Report> = {
  request: Request | null;
  report: Report | null;
  loading: boolean;
  error: Error | null;
};

const NO_COURSE_REPORT: HeldReports<SearchRequest, UnifiedSearchReport> = {
  request: null,
  report: null,
  loading: false,
  error: null,
};
const NO_MODULE_REPORT: HeldReports<ModuleSearchRequest, ModuleSearchReport> = {
  request: null,
  report: null,
  loading: false,
  error: null,
};

/** Return the submitted searches, the showing side's report and the submit action. */
export function useSearch(): {
  side: "courses" | "modules";
  report: SearchSideReport | null;
  loading: boolean;
  error: Error | null;
  submit: () => void;
} {
  const { value: language } = useProfileSelector((state) => state.language);
  const { value: side } = useProfileSelector((state) => state.search.side);
  const { value: activeOnly } = useProfileSelector(
    (state) => state.search.activeOnly,
  );
  const { value: query } = useProfileSelector((state) => state.search.query);
  const cache = useReadCache();
  const [courseSubmitted, setCourseSubmitted] = useState<{
    request: SearchRequest;
    serial: number;
  } | null>(null);
  const [moduleSubmitted, setModuleSubmitted] = useState<{
    request: ModuleSearchRequest;
    serial: number;
  } | null>(null);
  const [courseResult, setCourseResult] = useState(NO_COURSE_REPORT);
  const [moduleResult, setModuleResult] = useState(NO_MODULE_REPORT);

  const currentCourseRequest = courseSubmitted
    ? {
        ...courseSubmitted.request,
        display_language: language,
        include_inactive: !activeOnly,
      }
    : null;
  const currentModuleRequest = moduleSubmitted
    ? {
        ...moduleSubmitted.request,
        display_language: language,
        include_inactive: !activeOnly,
      }
    : null;

  useEffect(() => {
    if (!currentCourseRequest) return;
    const controller = new AbortController();
    const request = currentCourseRequest;
    setCourseResult((previous) => ({
      ...previous,
      request,
      loading: true,
      error: null,
    }));
    readCachedReport(
      cache,
      JSON.stringify(["search", request]),
      (signal) => searchCourses(request, signal),
      controller.signal,
    ).then(
      (report) => {
        if (!controller.signal.aborted)
          setCourseResult({ request, report, loading: false, error: null });
      },
      (caught: unknown) => {
        if (!controller.signal.aborted)
          setCourseResult({
            request,
            report: null,
            loading: false,
            error: caught instanceof Error ? caught : new Error(String(caught)),
          });
      },
    );
    return () => controller.abort();
  }, [
    cache,
    currentCourseRequest?.query,
    currentCourseRequest?.display_language,
    currentCourseRequest?.include_inactive,
    courseSubmitted?.serial,
  ]);

  useEffect(() => {
    if (!currentModuleRequest) return;
    const controller = new AbortController();
    const request = currentModuleRequest;
    setModuleResult((previous) => ({
      ...previous,
      request,
      loading: true,
      error: null,
    }));
    readCachedReport(
      cache,
      JSON.stringify(["module-search", request]),
      (signal) => searchModules(request, signal),
      controller.signal,
    ).then(
      (report) => {
        if (!controller.signal.aborted)
          setModuleResult({ request, report, loading: false, error: null });
      },
      (caught: unknown) => {
        if (!controller.signal.aborted)
          setModuleResult({
            request,
            report: null,
            loading: false,
            error: caught instanceof Error ? caught : new Error(String(caught)),
          });
      },
    );
    return () => controller.abort();
  }, [
    cache,
    currentModuleRequest?.query,
    currentModuleRequest?.display_language,
    currentModuleRequest?.include_inactive,
    moduleSubmitted?.serial,
  ]);

  // Each side's answer keeps its identity until its own search answers, so a flip is not a new one.
  const courseAnswer = useMemo<SearchSideReport | null>(
    () =>
      courseResult.report && { side: "courses", report: courseResult.report },
    [courseResult.report],
  );
  const moduleAnswer = useMemo<SearchSideReport | null>(
    () =>
      moduleResult.report && { side: "modules", report: moduleResult.report },
    [moduleResult.report],
  );
  const report = side === "courses" ? courseAnswer : moduleAnswer;

  const loading =
    side === "courses"
      ? Boolean(currentCourseRequest) &&
        (courseResult.request?.query !== currentCourseRequest?.query ||
          courseResult.request?.display_language !==
            currentCourseRequest?.display_language ||
          courseResult.request?.include_inactive !==
            currentCourseRequest?.include_inactive ||
          courseResult.loading)
      : Boolean(currentModuleRequest) &&
        (moduleResult.request?.query !== currentModuleRequest?.query ||
          moduleResult.request?.display_language !==
            currentModuleRequest?.display_language ||
          moduleResult.request?.include_inactive !==
            currentModuleRequest?.include_inactive ||
          moduleResult.loading);

  return {
    side,
    report,
    loading,
    error: side === "courses" ? courseResult.error : moduleResult.error,
    submit: () => {
      const submittedQuery = query;
      if (!submittedQuery.trim()) return;
      if (side === "courses")
        setCourseSubmitted((previous) => ({
          serial: (previous?.serial ?? 0) + 1,
          request: {
            query: submittedQuery,
            display_language: language,
            include_inactive: !activeOnly,
          },
        }));
      else
        setModuleSubmitted((previous) => ({
          serial: (previous?.serial ?? 0) + 1,
          request: {
            query: submittedQuery,
            display_language: language,
            include_inactive: !activeOnly,
          },
        }));
    },
  };
}
