/** Typed same-origin client for the official catalogue, its filter options and plan keys. */
import { postJson } from "./http";
import type {
  CatalogueFiltersReport,
  CatalogueReport,
  PlanKeysReport,
} from "./types";

/** Read the served official catalogue. */
export function readCatalogue(signal?: AbortSignal): Promise<CatalogueReport> {
  return postJson<CatalogueReport>("/api/catalogue", {}, signal);
}

/** Read only the filter options Search needs at startup. */
export function readCatalogueFilters(
  signal?: AbortSignal,
): Promise<CatalogueFiltersReport> {
  return postJson<CatalogueFiltersReport>("/api/catalogue/filters", {}, signal);
}

/** Read the sorted five-byte plan-link keys. */
export function readPlanKeys(signal?: AbortSignal): Promise<PlanKeysReport> {
  return postJson<PlanKeysReport>("/api/plan-keys", {}, signal);
}
