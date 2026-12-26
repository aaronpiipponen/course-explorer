/**
 * The tuning values of the flashing plan transfer.
 *
 * The payload characters per frame, frame rate, error-correction level and quiet zone set one
 * series of frames, and the two bounds size the drawn code and the image handed to the reader.
 */

/** Payload characters carried by one frame. */
export const CODE_PIECE_BYTES = 300;

/** Frames drawn per second, which is the speed of the loop. */
export const CODE_FRAMES_PER_SECOND = 8;

/** Error correction level of every frame's code. */
export const CODE_ECC = "L" as const;

/** Quiet zone around a code, in modules. */
export const CODE_QUIET_MODULES = 4;

/** Side in pixels of the square canvas that draws a frame. */
export const CODE_CANVAS_SIDE = 560;

/** Longest side in pixels of the image handed to the reader. */
export const SCAN_MAX_SIDE = 800;
