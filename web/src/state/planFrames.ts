/**
 * The frame text and the collector of the flashing plan transfer.
 *
 * The module holds no timer, no camera and no drawing, and it does not validate a payload. The
 * plan format's decode checks the collected payload when it is opened.
 */

/** One frame of a series: its 1-based position, the series total and its piece of the payload. */
export type PlanFrame = { index: number; total: number; piece: string };

/** The pieces held so far of one series. */
export type FrameCollection = {
  total: number;
  pieces: ReadonlyMap<number, string>;
};

const FRAME = /^(\d{1,4})\/(\d{1,4}):([A-Za-z0-9_-]+)$/u;

/** Cut one payload into the frame texts of a series of at most `pieceBytes` characters. */
export function splitPlanFrames(payload: string, pieceBytes: number): string[] {
  if (payload === "") throw new Error("The plan code cannot be made");
  const pieces: string[] = [];
  for (let start = 0; start < payload.length; start += pieceBytes)
    pieces.push(payload.slice(start, start + pieceBytes));
  return pieces.map(
    (piece, position) => `${position + 1}/${pieces.length}:${piece}`,
  );
}

/** Read one frame text, and return null for a text that is not a frame of a series. */
export function readPlanFrame(text: string): PlanFrame | null {
  const match = FRAME.exec(text);
  if (match === null) return null;
  const index = Number(match[1]);
  const total = Number(match[2]);
  if (index < 1 || index > total) return null;
  return { index, total, piece: match[3] };
}

/**
 * Add one frame to the collection it belongs to.
 *
 * A frame of another total starts a new collection holding only that frame, and a repeated index
 * keeps the first piece. The payload is returned once the collection holds every piece of its
 * series.
 */
export function addPlanFrame(
  collection: FrameCollection | null,
  frame: PlanFrame,
): { collection: FrameCollection; payload: string | null } {
  const pieces =
    collection === null || collection.total !== frame.total
      ? new Map<number, string>()
      : new Map(collection.pieces);
  if (!pieces.has(frame.index)) pieces.set(frame.index, frame.piece);
  const held: FrameCollection = { total: frame.total, pieces };
  if (pieces.size < frame.total) return { collection: held, payload: null };
  const ordered = [...pieces.entries()]
    .sort(([left], [right]) => left - right)
    .map(([, piece]) => piece);
  return { collection: held, payload: ordered.join("") };
}
