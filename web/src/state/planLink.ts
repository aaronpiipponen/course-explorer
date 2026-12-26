/**
 * The compact plan format, its encode and decode, and the address helpers of a plan link.
 *
 * The format writes every catalogue identity once in a table and refers to it by position, then
 * compresses the body. It performs no second validation and writes no store: a decoded profile goes
 * through the one validation boundary before any caller sees it.
 */
import type { CatalogueReport } from "../api/types";
import type { ImportedItem, ImportedPlan } from "../features/imports/plan";
import type { Profile } from "./types";
import { validateProfile } from "./validation";

/** The address fragment that carries a plan link. */
export const PLAN_LINK_PREFIX = "#plan=";

const VERSION = 3;
/** One shortened id is a fixed five-byte prefix of the 64-bit hash. */
export const ID_BYTES = 5;
/** The full hash size the shortened id is cut from. */
const HASH_BYTES = 8;
const INVALID_MESSAGE = "Invalid plan link";
const VERSION_MESSAGE = "Unsupported plan link version";
const MISMATCH_MESSAGE =
  "This plan link does not match this site's courses and modules";

/** A text value as the format writes it: a literal, a table index or a literal-and-index run. */
type EncodedText = string | number | { k: (string | number)[] };
type TextEncoderFn = (value: string) => EncodedText;
type TextDecoderFn = (value: unknown) => string;

/** One profile position that holds an identity or a graph or structure node path. */
type SlotKind =
  | "textList"
  | "nullableTextList"
  | "nullableItemList"
  | "nullableText"
  | "choiceMap"
  | "placementMap"
  | "textMap"
  | "pendingPlan";

type Slot = { readonly path: readonly string[]; readonly kind: SlotKind };

/** Every position the format rewrites, shared by encode and decode so the two never drift. */
const SLOTS: readonly Slot[] = [
  { path: ["selectedCourseIds"], kind: "textList" },
  { path: ["completedCourseIds"], kind: "textList" },
  { path: ["compare", "slots"], kind: "nullableItemList" },
  { path: ["prerequisites", "rootCourseId"], kind: "nullableText" },
  { path: ["prerequisites", "excludedCourseIds"], kind: "textList" },
  { path: ["prerequisites", "completedNodeKeys"], kind: "textList" },
  { path: ["prerequisites", "excludedNodeKeys"], kind: "textList" },
  { path: ["discover", "customCourseIds"], kind: "nullableTextList" },
  { path: ["structure", "programmeGroupIds"], kind: "textList" },
  { path: ["structure", "courseOrder"], kind: "textList" },
  { path: ["structure", "choices"], kind: "choiceMap" },
  { path: ["structure", "coursePlacements"], kind: "placementMap" },
  { path: ["structure", "modulePlacements"], kind: "placementMap" },
  { path: ["structure", "moduleVersions"], kind: "textMap" },
  { path: ["pendingPlanImport"], kind: "pendingPlan" },
];

type ValueCodec = {
  encode(value: unknown, text: TextEncoderFn): unknown;
  decode(value: unknown, text: TextDecoderFn): unknown;
};

const CODECS: Record<SlotKind, ValueCodec> = {
  textList: {
    encode: (value, text) =>
      (value as readonly string[]).map((item) => text(item)),
    decode: (value, text) => decodeArray(value, (item) => text(item)),
  },
  nullableTextList: {
    encode: (value, text) =>
      value === null
        ? null
        : (value as readonly string[]).map((item) => text(item)),
    decode: (value, text) =>
      value === null ? null : decodeArray(value, (item) => text(item)),
  },
  nullableItemList: {
    encode: (value, text) =>
      (value as readonly (string | null)[]).map((item) =>
        item === null ? null : text(item),
      ),
    decode: (value, text) =>
      decodeArray(value, (item) => (item === null ? null : text(item))),
  },
  nullableText: {
    encode: (value, text) => (value === null ? null : text(value as string)),
    decode: (value, text) => (value === null ? null : text(value)),
  },
  choiceMap: {
    encode: (value, text) =>
      Object.entries(value as Record<string, readonly string[]>).map(
        ([key, options]) => [text(key), options.map((option) => text(option))],
      ),
    decode: (value, text) =>
      decodePairs(value, text, (options) =>
        decodeArray(options, (option) => text(option)),
      ),
  },
  placementMap: {
    encode: (value, text) =>
      Object.entries(value as Record<string, string | null>).map(
        ([key, target]) => [text(key), target === null ? null : text(target)],
      ),
    decode: (value, text) =>
      decodePairs(value, text, (target) =>
        target === null ? null : text(target),
      ),
  },
  textMap: {
    encode: (value, text) =>
      Object.entries(value as Record<string, string>).map(([key, item]) => [
        text(key),
        text(item),
      ]),
    decode: (value, text) => decodePairs(value, text, text),
  },
  pendingPlan: {
    encode: (value, text) =>
      value === null
        ? null
        : {
            programmes: encodePlanItems(
              (value as ImportedPlan).programmes,
              text,
            ),
          },
    decode: (value, text) => {
      if (value === null) return null;
      if (!isRecord(value) || !Array.isArray(value.programmes))
        throw new Error(INVALID_MESSAGE);
      return { programmes: decodePlanItems(value.programmes, text) };
    },
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function lastKey(path: readonly string[]): string {
  return path[path.length - 1];
}

function requiredContainer(
  state: Record<string, unknown>,
  path: readonly string[],
): Record<string, unknown> {
  let current = state;
  for (const key of path.slice(0, -1))
    current = current[key] as Record<string, unknown>;
  return current;
}

function optionalContainer(
  state: Record<string, unknown>,
  path: readonly string[],
): Record<string, unknown> | null {
  let current: unknown = state;
  for (const key of path.slice(0, -1)) {
    if (current === undefined) return null;
    if (!isRecord(current)) throw new Error(INVALID_MESSAGE);
    current = current[key];
  }
  if (current === undefined) return null;
  if (!isRecord(current)) throw new Error(INVALID_MESSAGE);
  return current;
}

function decodeArray(
  value: unknown,
  decode: (item: unknown) => unknown,
): unknown[] {
  if (!Array.isArray(value)) throw new Error(INVALID_MESSAGE);
  return value.map(decode);
}

function decodePairs(
  value: unknown,
  decodeKey: TextDecoderFn,
  decodeValue: (item: unknown) => unknown,
): Record<string, unknown> {
  if (!Array.isArray(value)) throw new Error(INVALID_MESSAGE);
  return Object.fromEntries(
    value.map((pair) => {
      if (!Array.isArray(pair) || pair.length !== 2)
        throw new Error(INVALID_MESSAGE);
      return [decodeKey(pair[0]), decodeValue(pair[1])];
    }),
  );
}

function encodePlanItems(
  items: readonly ImportedItem[],
  text: TextEncoderFn,
): unknown[] {
  return items.map((item) =>
    item.kind === "module"
      ? {
          kind: item.kind,
          groupId: item.groupId === null ? null : text(item.groupId),
          versionId: item.versionId === null ? null : text(item.versionId),
          code: item.code,
          name: item.name,
          children: encodePlanItems(item.children, text),
        }
      : {
          kind: item.kind,
          groupId: item.groupId === null ? null : text(item.groupId),
          code: item.code,
          name: item.name,
          completed: item.completed,
        },
  );
}

function decodePlanItems(value: unknown, text: TextDecoderFn): unknown[] {
  if (!Array.isArray(value)) throw new Error(INVALID_MESSAGE);
  return value.map((raw) => {
    if (!isRecord(raw)) throw new Error(INVALID_MESSAGE);
    if (raw.kind === "module")
      return {
        kind: "module",
        groupId: raw.groupId === null ? null : text(raw.groupId),
        versionId: raw.versionId === null ? null : text(raw.versionId),
        code: raw.code,
        name: raw.name,
        children: decodePlanItems(raw.children, text),
      };
    return {
      kind: raw.kind,
      groupId: raw.groupId === null ? null : text(raw.groupId),
      code: raw.code,
      name: raw.name,
      completed: raw.completed,
    };
  });
}

/** Register the catalogue ids a profile refers to, in first-use order, as table positions. */
class IdTable {
  readonly #positions = new Map<string, number>();
  readonly #keys: Uint8Array[] = [];

  indexOf(id: string): number {
    const held = this.#positions.get(id);
    if (held !== undefined) return held;
    const position = this.#keys.length;
    this.#positions.set(id, position);
    this.#keys.push(fnv1a(id));
    return position;
  }

  /** Return the table's shortened keys in first-use order as one base64url string. */
  encoded(): string {
    const bytes = new Uint8Array(this.#keys.length * ID_BYTES);
    this.#keys.forEach((hash, position) =>
      bytes.set(hash.subarray(0, ID_BYTES), position * ID_BYTES),
    );
    return toBase64Url(bytes);
  }
}

/** Return one identity's five-byte plan-link key. */
export function planKey(value: string): Uint8Array {
  return fnv1a(value).subarray(0, ID_BYTES);
}

/** Return whether one value's five-byte key is in the sorted catalogue key set. */
function hasPlanKey(keys: Uint8Array, value: string): boolean {
  const hash = fnv1a(value);
  let low = 0;
  let high = keys.length / ID_BYTES - 1;
  while (low <= high) {
    const middle = (low + high) >>> 1;
    let order = 0;
    for (let index = 0; index < ID_BYTES; index += 1) {
      const left = keys[middle * ID_BYTES + index];
      const right = hash[index];
      if (left !== right) {
        order = left < right ? -1 : 1;
        break;
      }
    }
    if (order === 0) return true;
    if (order < 0) low = middle + 1;
    else high = middle - 1;
  }
  return false;
}

/**
 * Write one text value at an id position.
 *
 * A whole identity becomes its table index. A value whose `/`- and `:`-separated segments include
 * an identity becomes a literal-and-index run, and any other value stays as it is.
 */
function encodeText(
  value: string,
  keys: Uint8Array,
  table: IdTable,
): EncodedText {
  if (hasPlanKey(keys, value)) return table.indexOf(value);
  const parts: (string | number)[] = [];
  let literal = "";
  let found = false;
  for (const token of value.split(/([/:])/u)) {
    if (token !== "/" && token !== ":" && hasPlanKey(keys, token)) {
      found = true;
      if (literal !== "") {
        parts.push(literal);
        literal = "";
      }
      parts.push(table.indexOf(token));
    } else {
      literal += token;
    }
  }
  if (!found) return value;
  if (literal !== "") parts.push(literal);
  return { k: parts };
}

function tableEntry(table: readonly string[], index: number): string {
  if (!Number.isInteger(index) || index < 0 || index >= table.length)
    throw new Error(INVALID_MESSAGE);
  return table[index];
}

/** Read one text value at an id position back into its exact string. */
function decodeText(value: unknown, table: readonly string[]): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return tableEntry(table, value);
  if (isRecord(value) && Array.isArray(value.k)) {
    let output = "";
    for (const part of value.k) {
      if (typeof part === "string") output += part;
      else if (typeof part === "number") output += tableEntry(table, part);
      else throw new Error(INVALID_MESSAGE);
    }
    return output;
  }
  throw new Error(INVALID_MESSAGE);
}

function walkEncode(state: Record<string, unknown>, text: TextEncoderFn): void {
  for (const slot of SLOTS) {
    const container = requiredContainer(state, slot.path);
    const key = lastKey(slot.path);
    container[key] = CODECS[slot.kind].encode(container[key], text);
  }
}

function walkDecode(state: Record<string, unknown>, text: TextDecoderFn): void {
  for (const slot of SLOTS) {
    const container = optionalContainer(state, slot.path);
    if (container === null) continue;
    const key = lastKey(slot.path);
    if (container[key] === undefined) continue;
    container[key] = CODECS[slot.kind].decode(container[key], text);
  }
}

/** The high and low 32-bit halves of the 64-bit FNV-1a offset basis. */
const FNV_HIGH = 0xcbf29ce4;
const FNV_LOW = 0x84222325;
/** The low part of the FNV prime, which is 2^40 + this value. */
const FNV_PRIME_LOW = 0x1b3;

const textEncoder = new TextEncoder();

/**
 * Return the big-endian 64-bit FNV-1a hash of one identity's UTF-8 bytes.
 *
 * The two 32-bit halves perform the same 64-bit arithmetic as BigInt without one BigInt operation
 * per byte, so every hash and every shortened id stays byte-identical to the format's values.
 */
function fnv1a(value: string): Uint8Array<ArrayBuffer> {
  let high = FNV_HIGH;
  let low = FNV_LOW;
  for (const byte of textEncoder.encode(value)) {
    low = (low ^ byte) >>> 0;
    // The prime is 2^40 + 0x1b3. The 2^40 part shifts past bit 64 and drops out, while the low
    // 24 bits shifted by 8 and the product's carry feed the high half.
    const carry = Math.floor((low * FNV_PRIME_LOW) / 0x100000000);
    high = (high * FNV_PRIME_LOW + ((low & 0xffffff) << 8) + carry) >>> 0;
    low = Math.imul(low, FNV_PRIME_LOW) >>> 0;
  }
  const bytes = new Uint8Array(HASH_BYTES);
  for (let index = 0; index < 4; index += 1) {
    bytes[index] = (high >>> (8 * (3 - index))) & 0xff;
    bytes[index + 4] = (low >>> (8 * (3 - index))) & 0xff;
  }
  return bytes;
}

/** Identities hashed between two yields to the browser. */
const HASH_BATCH = 1_000;

/** Give the browser a task boundary, so a catalogue scan never holds one frame. */
function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

/** Yield every catalogue identity in the order the catalogue carries it. */
export function* catalogueIdValues(
  catalogue: CatalogueReport,
): Generator<string> {
  for (const course of catalogue.courses) yield course.group_id;
  for (const module of catalogue.modules) {
    yield module.group_id;
    for (const candidate of module.candidates)
      yield candidate.source_version_id;
  }
}

const keysByCatalogue = new WeakMap<
  CatalogueReport,
  Promise<ReadonlyMap<string, string | null>>
>();

/**
 * Return every catalogue identity's five-byte key, computed and shared once per catalogue.
 *
 * A key is stored as null only when two different identities share it, so decoding refuses it
 * instead of choosing one.
 */
function catalogueKeys(
  catalogue: CatalogueReport,
): Promise<ReadonlyMap<string, string | null>> {
  const held = keysByCatalogue.get(catalogue);
  if (held !== undefined) return held;
  const built = buildCatalogueKeys(catalogue);
  keysByCatalogue.set(catalogue, built);
  return built;
}

async function buildCatalogueKeys(
  catalogue: CatalogueReport,
): Promise<ReadonlyMap<string, string | null>> {
  // Let the opening import surface paint before the scan starts.
  await yieldToBrowser();
  const keys = new Map<string, string | null>();
  let batch = 0;
  for (const id of catalogueIdValues(catalogue)) {
    const key = shortKey(fnv1a(id));
    const held = keys.get(key);
    if (held === undefined) keys.set(key, id);
    else if (held !== id) keys.set(key, null);
    batch += 1;
    if (batch === HASH_BATCH) {
      batch = 0;
      await yieldToBrowser();
    }
  }
  return keys;
}

function shortKey(bytes: Uint8Array): string {
  let key = "";
  for (let index = 0; index < ID_BYTES; index += 1)
    key += bytes[index].toString(16).padStart(2, "0");
  return key;
}

/**
 * Resolve every shortened table id against this catalogue, refusing a key that matches no identity
 * or several identities.
 */
function resolveTable(
  bytes: Uint8Array,
  keys: ReadonlyMap<string, string | null>,
): string[] {
  if (bytes.length % ID_BYTES !== 0) throw new Error(INVALID_MESSAGE);
  const table: string[] = [];
  for (let start = 0; start < bytes.length; start += ID_BYTES) {
    const found = keys.get(shortKey(bytes.subarray(start, start + ID_BYTES)));
    if (found === undefined || found === null)
      throw new Error(MISMATCH_MESSAGE);
    table.push(found);
  }
  return table;
}

const BASE64URL = /^[A-Za-z0-9_-]*$/u;

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let start = 0; start < bytes.length; start += chunk)
    binary += String.fromCharCode(...bytes.subarray(start, start + chunk));
  return btoa(binary)
    .replace(/\+/gu, "-")
    .replace(/\//gu, "_")
    .replace(/=+$/u, "");
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  if (!BASE64URL.test(text)) throw new Error(INVALID_MESSAGE);
  const standard = text.replace(/-/gu, "+").replace(/_/gu, "/");
  const padded = standard + "=".repeat((4 - (standard.length % 4)) % 4);
  let binary: string;
  try {
    binary = atob(padded);
  } catch {
    throw new Error(INVALID_MESSAGE);
  }
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1)
    bytes[index] = binary.charCodeAt(index);
  return bytes;
}

/** Run one byte array through a compression or decompression stream. */
async function pipe(
  bytes: Uint8Array<ArrayBuffer>,
  stream: CompressionStream | DecompressionStream,
): Promise<Uint8Array<ArrayBuffer>> {
  const writer = stream.writable.getWriter();
  const [buffer] = await Promise.all([
    new Response(stream.readable).arrayBuffer(),
    (async () => {
      await writer.write(bytes);
      await writer.close();
    })(),
  ]);
  return new Uint8Array(buffer);
}

/** Return the text after `#plan=` when the hash starts with it, and null for another hash. */
export function readPlanFragment(hash: string): string | null {
  return hash.startsWith(PLAN_LINK_PREFIX)
    ? hash.slice(PLAN_LINK_PREFIX.length)
    : null;
}

/** Return the address of one link that carries the encoded payload. */
export function planLinkAddress(payload: string): string {
  return `${window.location.origin}/${PLAN_LINK_PREFIX}${payload}`;
}

/** Decode one served plan-key body into its sorted five-byte keys. */
export function decodePlanKeys(text: string): Uint8Array {
  const bytes = fromBase64Url(text);
  if (bytes.length % ID_BYTES !== 0)
    throw new Error("The plan-link key set is invalid");
  return bytes;
}

/** Encode one profile as the payload of a plan link against the served plan keys. */
export async function encodePlanLink(
  profile: Profile,
  planKeys: Uint8Array,
): Promise<string> {
  const table = new IdTable();
  const state = structuredClone(profile.state) as unknown as Record<
    string,
    unknown
  >;
  const structure = state.structure as Record<string, unknown> | undefined;
  if (structure) delete structure.courseHolders;
  walkEncode(state, (value) => encodeText(value, planKeys, table));
  const body = JSON.stringify({
    n: profile.name,
    s: state,
    t: table.encoded(),
  });
  const compressed = await pipe(
    new TextEncoder().encode(body),
    new CompressionStream("deflate-raw"),
  );
  const header = new Uint8Array(1 + compressed.length);
  header[0] = VERSION;
  header.set(compressed, 1);
  return toBase64Url(header);
}

/**
 * Decode one plan-link payload against the served catalogue.
 *
 * Every refusal throws a plain `Error` whose message is one of the three format messages, and the
 * decoded profile is returned only when the one validation boundary accepts it.
 */
export async function decodePlanLink(
  payload: string,
  catalogue: CatalogueReport,
): Promise<Profile> {
  const bytes = fromBase64Url(payload);
  if (bytes.length < 1) throw new Error(INVALID_MESSAGE);
  if (bytes[0] !== VERSION) throw new Error(VERSION_MESSAGE);
  let body: unknown;
  try {
    const inflated = await pipe(
      bytes.subarray(1),
      new DecompressionStream("deflate-raw"),
    );
    body = JSON.parse(new TextDecoder().decode(inflated));
  } catch {
    throw new Error(INVALID_MESSAGE);
  }
  if (
    !isRecord(body) ||
    typeof body.n !== "string" ||
    !isRecord(body.s) ||
    typeof body.t !== "string"
  )
    throw new Error(INVALID_MESSAGE);
  const table = resolveTable(
    fromBase64Url(body.t),
    await catalogueKeys(catalogue),
  );
  const state = structuredClone(body.s);
  walkDecode(state, (value) => decodeText(value, table));
  try {
    return validateProfile({ name: body.n, state });
  } catch (caught) {
    throw new Error(INVALID_MESSAGE, { cause: caught });
  }
}
