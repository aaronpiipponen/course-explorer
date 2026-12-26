/** Typed same-origin clients for the discovery command reports. */
import { postJson } from "./http";
import type {
  DiscoveryRequest,
  NextCoursesReport,
  RecommendationsReport,
  RecommendationsRequest,
  RecommendedModulesReport,
  RecommendedModulesRequest,
} from "./types";

/** Read next-course coverage for one discovery request. */
export function readNextCourses(
  request: DiscoveryRequest,
  signal?: AbortSignal,
): Promise<NextCoursesReport> {
  return postJson("/api/next-courses", request, signal);
}

/** Read similarity recommendations for one recommendation request. */
export function readRecommendations(
  request: RecommendationsRequest,
  signal?: AbortSignal,
): Promise<RecommendationsReport> {
  return postJson("/api/recommendations", request, signal);
}

/** Read the modules closest to one discovery basis. */
export function readRecommendedModules(
  request: RecommendedModulesRequest,
  signal?: AbortSignal,
): Promise<RecommendedModulesReport> {
  return postJson("/api/recommended-modules", request, signal);
}
