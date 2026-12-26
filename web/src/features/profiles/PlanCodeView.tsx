/** The looping drawing of one plan transfer's frames inside one fixed square canvas. */
import { useLayoutEffect, useMemo, useRef } from "react";
import { useWording } from "../../shared/useWording";
import { splitPlanFrames } from "../../state/planFrames";
import {
  CODE_CANVAS_SIDE,
  CODE_FRAMES_PER_SECOND,
  CODE_PIECE_BYTES,
} from "./codeTransfer";
import { drawMatrix, encodeFrameMatrices } from "./planCode";

/** Draw one payload's frames in a loop, from the first frame and back to it. */
export function PlanCodeView({ payload }: { payload: string }) {
  const { t } = useWording();
  const frames = useMemo(
    () => splitPlanFrames(payload, CODE_PIECE_BYTES),
    [payload],
  );
  const matrices = useMemo(() => encodeFrameMatrices(frames), [frames]);
  const canvas = useRef<HTMLCanvasElement>(null);
  // The loop paints the canvas directly, so an advancing frame re-renders nothing.
  useLayoutEffect(() => {
    const element = canvas.current;
    if (element === null) return;
    const context = element.getContext("2d");
    if (context === null) throw new Error("The code canvas has no context");
    let shown = 0;
    drawMatrix(context, matrices[shown], element.width);
    const timer = setInterval(() => {
      shown = (shown + 1) % matrices.length;
      drawMatrix(context, matrices[shown], element.width);
    }, 1000 / CODE_FRAMES_PER_SECOND);
    return () => clearInterval(timer);
  }, [matrices]);
  return (
    <>
      <canvas
        className="plan-code-canvas"
        role="img"
        aria-label={t("Code with the plan")}
        width={CODE_CANVAS_SIDE}
        height={CODE_CANVAS_SIDE}
        ref={canvas}
      />
      <div className="plan-code-caption">
        {t("Pieces: {count}, repeating", { count: frames.length })}
      </div>
    </>
  );
}
