/** One shared coalescing reader for the catalogue, filter-options and plan-key reports. */
import { readCachedReport } from "../../app/cachedRead";
import type { ReadCache } from "../../app/readCache";
import {
  readCatalogue,
  readCatalogueFilters,
  readPlanKeys,
} from "../../api/catalogue";
import type {
  CatalogueFiltersReport,
  CatalogueReport,
  PlanKeysReport,
} from "../../api/types";

const CATALOGUE_KEY = JSON.stringify(["catalogue"]);
const FILTERS_KEY = JSON.stringify(["catalogue", "filters"]);
const PLAN_KEYS_KEY = JSON.stringify(["plan-keys"]);

/**
 * Return the catalogue the read cache already holds, or null while it is absent.
 *
 * The synchronous check lets a filter panel open with its controls on the same frame as a cache hit.
 */
export function cachedCatalogue(cache: ReadCache): CatalogueReport | null {
  return cache.get<CatalogueReport>(CATALOGUE_KEY) ?? null;
}

/** Return the filter-options report the cache already holds, or null while it is absent. */
export function cachedCatalogueFilters(
  cache: ReadCache,
): CatalogueFiltersReport | null {
  return cache.get<CatalogueFiltersReport>(FILTERS_KEY) ?? null;
}

type PendingReport<T> = {
  identity: string;
  promise: Promise<T>;
};

/**
 * Return one report, reading it once and sharing one in-flight fetch per cache.
 *
 * A settled report lives in the cache. A fetch in progress is shared by every caller of the same
 * cache generation while the identity matches, so simultaneous initial consumers send one request,
 * and the fetch finishes even when one consumer stops waiting. A cache that observed another
 * dataset identity never reuses the pending entry.
 */
function coalesced<T extends { dataset_identity: string }>(
  pending: WeakMap<ReadCache, PendingReport<T>>,
  key: string,
  read: (signal: AbortSignal) => Promise<T>,
  cache: ReadCache,
): Promise<T> {
  const hit = cache.get<T>(key);
  if (hit !== undefined) return Promise.resolve(hit);
  const identity = cache.getDatasetIdentity();
  const existing = pending.get(cache);
  if (existing && existing.identity === identity) return existing.promise;
  const controller = new AbortController();
  const promise = readCachedReport(cache, key, read, controller.signal);
  const entry: PendingReport<T> = { identity, promise };
  pending.set(cache, entry);
  const settle = () => {
    if (pending.get(cache) === entry) pending.delete(cache);
  };
  promise.then(settle, settle);
  return promise;
}

const pendingCatalogue = new WeakMap<
  ReadCache,
  PendingReport<CatalogueReport>
>();

/**
 * Return the official catalogue, reading it once and sharing one in-flight fetch.
 *
 * The cache holds the settled catalogue. A fetch in progress is shared by every caller of the same
 * cache generation, so simultaneous initial consumers send one request, and the fetch finishes even
 * when one consumer stops waiting. A cache that observed another dataset identity never reuses the
 * pending entry.
 */
export function readCachedCatalogue(
  cache: ReadCache,
): Promise<CatalogueReport> {
  return coalesced(pendingCatalogue, CATALOGUE_KEY, readCatalogue, cache);
}

const pendingFilters = new WeakMap<
  ReadCache,
  PendingReport<CatalogueFiltersReport>
>();

/** Return the small filter-options report, reading it once and sharing one in-flight fetch. */
export function readCachedCatalogueFilters(
  cache: ReadCache,
): Promise<CatalogueFiltersReport> {
  return coalesced(pendingFilters, FILTERS_KEY, readCatalogueFilters, cache);
}

const pendingPlanKeys = new WeakMap<ReadCache, PendingReport<PlanKeysReport>>();

/** Return the plan-link keys, reading them once and sharing one in-flight fetch. */
export function readCachedPlanKeys(cache: ReadCache): Promise<PlanKeysReport> {
  return coalesced(pendingPlanKeys, PLAN_KEYS_KEY, readPlanKeys, cache);
}
