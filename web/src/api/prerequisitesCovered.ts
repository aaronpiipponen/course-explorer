/** Typed same-origin client for the Prerequisites covered search filter's answer. */
import { postJson } from "./http";
import type {
  PrerequisitesCoveredReport,
  PrerequisitesCoveredRequest,
} from "./types";

/** Read the covered canonical identities for one Prerequisites covered filter request. */
export function readPrerequisitesCovered(
  request: PrerequisitesCoveredRequest,
  signal?: AbortSignal,
): Promise<PrerequisitesCoveredReport> {
  return postJson("/api/prerequisites-covered", request, signal);
}
