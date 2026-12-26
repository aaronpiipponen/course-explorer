/** Typed same-origin client for the unified-search and module-search reports. */
import { postJson } from "./http";
import type {
  ModuleSearchReport,
  ModuleSearchRequest,
  SearchRequest,
  UnifiedSearchReport,
} from "./types";

/** Search courses through the configured backend methods. */
export function searchCourses(
  request: SearchRequest,
  signal?: AbortSignal,
): Promise<UnifiedSearchReport> {
  return postJson("/api/search", request, signal);
}

/** Search modules and programmes through the configured backend methods. */
export function searchModules(
  request: ModuleSearchRequest,
  signal?: AbortSignal,
): Promise<ModuleSearchReport> {
  return postJson("/api/module-search", request, signal);
}
