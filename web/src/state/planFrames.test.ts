/** Proof that a recorded series of plan frames is read back and collected into its payload. */
import { describe, expect, it } from "vitest";
import jsQR from "jsqr";
import { CODE_PIECE_BYTES } from "../features/profiles/codeTransfer";
import { encodeFrameMatrices } from "../features/profiles/planCode";
import {
  addPlanFrame,
  readPlanFrame,
  splitPlanFrames,
  type FrameCollection,
} from "./planFrames";

const ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** Return a payload of `length` base64url characters from one fixed seed. */
function payloadOf(length: number): string {
  let seed = 20261123;
  let text = "";
  for (let index = 0; index < length; index += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    text += ALPHABET[seed >>> 26];
  }
  return text;
}

/** Paint one matrix as an RGBA image, four pixels per module, as jsdom has no canvas. */
function paint(matrix: boolean[][]): {
  data: Uint8ClampedArray;
  width: number;
} {
  const scale = 4;
  const width = matrix.length * scale;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  matrix.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (!dark) return;
      for (let py = 0; py < scale; py += 1)
        for (let px = 0; px < scale; px += 1) {
          const offset = ((y * scale + py) * width + x * scale + px) * 4;
          data[offset] = 0;
          data[offset + 1] = 0;
          data[offset + 2] = 0;
        }
    }),
  );
  return { data, width };
}

describe("plan frames", () => {
  it("reads a looping series of recorded frames in any order and rebuilds the payload", () => {
    const payload = payloadOf(1500);
    const frames = splitPlanFrames(payload, CODE_PIECE_BYTES);
    expect(frames).toHaveLength(5);

    const matrices = encodeFrameMatrices(frames);
    expect(new Set(matrices.map((matrix) => matrix.length)).size).toBe(1);
    const decoded = matrices.map((matrix) => {
      const { data, width } = paint(matrix);
      const found = jsQR(data, width, width, {
        inversionAttempts: "dontInvert",
      });
      if (found === null) throw new Error("a frame could not be read back");
      return found.data;
    });
    expect(decoded).toEqual(frames);

    expect(readPlanFrame("https://example.invalid/")).toBeNull();
    expect(readPlanFrame("6/5:AAAA")).toBeNull();

    const piece = (index: number) => frames[index - 1];
    const series = [
      piece(4),
      piece(5),
      "https://example.invalid/",
      piece(4),
      "1/9:AAAA",
      piece(4),
      piece(5),
      piece(1),
      piece(2),
      piece(3),
    ];
    let collection: FrameCollection | null = null;
    const trace: { total: number; size: number; payload: string | null }[] = [];
    for (const text of series) {
      const frame = readPlanFrame(text);
      if (frame === null) continue;
      const added = addPlanFrame(collection, frame);
      collection = added.collection;
      trace.push({
        total: added.collection.total,
        size: added.collection.pieces.size,
        payload: added.payload,
      });
    }

    // The repeated piece keeps the first one, and the frame of another total restarts the
    // collection before the series is read again from its fourth piece.
    expect(trace.map(({ total, size }) => [total, size])).toEqual([
      [5, 1],
      [5, 2],
      [5, 2],
      [9, 1],
      [5, 1],
      [5, 2],
      [5, 3],
      [5, 4],
      [5, 5],
    ]);
    expect(trace.slice(0, -1).every((entry) => entry.payload === null)).toBe(
      true,
    );
    expect(trace[trace.length - 1].payload).toBe(payload);
  });
});
