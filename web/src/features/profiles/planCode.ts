/** The drawing of plan frames as QR matrices. */
import { encode } from "uqr";
import { CODE_ECC, CODE_QUIET_MODULES } from "./codeTransfer";

/**
 * Encode every frame at the largest QR version any of them needs.
 *
 * One series keeps one drawing size, so a shorter last frame and a two-digit piece index never
 * change the size of the code on the screen.
 */
export function encodeFrameMatrices(frames: string[]): boolean[][][] {
  const encodings = frames.map((frame) =>
    encode(frame, { ecc: CODE_ECC, border: CODE_QUIET_MODULES }),
  );
  const version = Math.max(...encodings.map((encoding) => encoding.version));
  return frames.map(
    (frame) =>
      encode(frame, {
        ecc: CODE_ECC,
        border: CODE_QUIET_MODULES,
        minVersion: version,
      }).data,
  );
}

/** Draw one matrix black on white, centered at a whole-pixel module size. */
export function drawMatrix(
  context: CanvasRenderingContext2D,
  matrix: boolean[][],
  side: number,
): void {
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, side, side);
  const moduleSide = Math.floor(side / matrix.length);
  const offset = Math.floor((side - moduleSide * matrix.length) / 2);
  context.fillStyle = "#000000";
  matrix.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark)
        context.fillRect(
          offset + x * moduleSide,
          offset + y * moduleSide,
          moduleSide,
          moduleSide,
        );
    }),
  );
}
