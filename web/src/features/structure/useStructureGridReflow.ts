/**
 * Animate structure course cards when their grid's column count changes while the pane around it
 * animates its width.
 *
 * The pane's width changes in CSS, so the cards' Framer layout projection never measures the new
 * grid. This observer watches the used grid tracks, and when a column disappears or returns it
 * flips each moved card from its old grid position to its new one with relative left and top
 * offsets. The grid height animates with the same duration and curve, so the card offsets and the
 * grid height share the main thread. While the height animates, the grid clips its vertical
 * overflow so no card paints outside its grid. Cards that keep their slot are left alone, and a
 * card added or removed only updates the reference positions.
 */
import { useEffect, type RefObject } from "react";
import { PHONE_RISE_EASE } from "../../shared/phoneMotion";

/** One grid reflow's duration and curve, matching the pane's own motion. */
const FLIP_MS = 320;
const FLIP_EASING = `cubic-bezier(${PHONE_RISE_EASE.join(", ")})`;

type Point = { left: number; top: number };

/** Read the card's running relative offset, treating an absent value as zero. */
function cardOffset(card: HTMLElement): Point {
  const style = getComputedStyle(card);
  const left = Number.parseFloat(style.left);
  const top = Number.parseFloat(style.top);
  return {
    left: Number.isFinite(left) ? left : 0,
    top: Number.isFinite(top) ? top : 0,
  };
}

/** The layout position of each card inside the grid, excluding any running flip. */
function cardPoints(grid: HTMLElement): Map<HTMLElement, Point> {
  const gridBox = grid.getBoundingClientRect();
  const points = new Map<HTMLElement, Point>();
  for (const card of grid.querySelectorAll<HTMLElement>(
    ".structure-course-slot",
  )) {
    const box = card.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) continue;
    const shift = cardOffset(card);
    points.set(card, {
      left: box.left - gridBox.left - shift.left,
      top: box.top - gridBox.top - shift.top,
    });
  }
  return points;
}

/**
 * Flip the cards of one structure grid when the pane's width change reflows its columns.
 *
 * `enabled` is false while the pane itself slides or a card is being dragged, so those motions
 * keep their own owners.
 */
export function useStructureGridReflow(
  gridRef: RefObject<HTMLDivElement | null>,
  enabled = true,
): void {
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid || !enabled) return;
    if (typeof ResizeObserver === "undefined") return;
    let columns = "";
    let height: number | null = null;
    let points: Map<HTMLElement, Point> | null = null;
    let heightAnimation: Animation | null = null;
    const animations = new Map<HTMLElement, Animation>();
    const settle = () => {
      for (const animation of animations.values()) animation.cancel();
      animations.clear();
      heightAnimation?.cancel();
      heightAnimation = null;
      grid.style.alignContent = "";
      grid.style.clipPath = "";
    };
    const flip = (card: HTMLElement, left: number, top: number) => {
      const running = animations.get(card);
      let x = 0;
      let y = 0;
      if (running) {
        const current = cardOffset(card);
        x = current.left;
        y = current.top;
        running.cancel();
        animations.delete(card);
      }
      if (typeof card.animate !== "function") return;
      const animation = card.animate(
        [
          { left: `${left + x}px`, top: `${top + y}px` },
          { left: "0px", top: "0px" },
        ],
        { duration: FLIP_MS, easing: FLIP_EASING },
      );
      animations.set(card, animation);
      animation.onfinish = () => {
        if (animations.get(card) === animation) animations.delete(card);
      };
    };
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const tracks = getComputedStyle(grid).gridTemplateColumns;
      const next = cardPoints(grid);
      if (points === null) {
        columns = tracks;
        height = grid.getBoundingClientRect().height;
        points = next;
        return;
      }
      if (tracks !== columns) {
        const from =
          heightAnimation !== null
            ? grid.getBoundingClientRect().height
            : height;
        heightAnimation?.cancel();
        heightAnimation = null;
        grid.style.alignContent = "";
        grid.style.clipPath = "";
        const to = grid.getBoundingClientRect().height;
        if (
          from !== null &&
          Math.abs(to - from) >= 0.5 &&
          typeof grid.animate === "function"
        ) {
          grid.style.alignContent = "start";
          grid.style.clipPath = "inset(0 -100vw 0 -100vw)";
          const animation = grid.animate(
            [{ height: `${from}px` }, { height: `${to}px` }],
            { duration: FLIP_MS, easing: FLIP_EASING },
          );
          heightAnimation = animation;
          animation.onfinish = () => {
            if (heightAnimation !== animation) return;
            heightAnimation = null;
            height = to;
            grid.style.alignContent = "";
            grid.style.clipPath = "";
          };
        } else {
          height = to;
        }
        for (const [card, point] of next) {
          const previous = points.get(card);
          if (!previous) continue;
          const left = previous.left - point.left;
          const top = previous.top - point.top;
          if (Math.abs(left) < 0.5 && Math.abs(top) < 0.5) continue;
          flip(card, left, top);
        }
      } else if (heightAnimation === null) {
        height = grid.getBoundingClientRect().height;
      }
      columns = tracks;
      points = next;
    });
    observer.observe(grid);
    return () => {
      observer.disconnect();
      settle();
    };
  }, [gridRef, enabled]);
}
