/** Test helper: build the sorted plan-key blob a catalogue would be served with. */
import type { CatalogueReport } from "../api/types";
import { ID_BYTES, catalogueIdValues, planKey } from "../state/planLink";

function compareKeys(left: Uint8Array, right: Uint8Array): number {
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index])
      return left[index] < right[index] ? -1 : 1;
  }
  return 0;
}

/** Return the sorted five-byte keys for every id in one catalogue. */
export function planKeysFor(catalogue: CatalogueReport): Uint8Array {
  const ids = new Set(catalogueIdValues(catalogue));
  const keys = [...ids].map(planKey).sort(compareKeys);
  const bytes = new Uint8Array(keys.length * ID_BYTES);
  keys.forEach((key, position) => bytes.set(key, position * ID_BYTES));
  return bytes;
}
