/** Pin the active structure row while the drawer changes the pane's width. */
import { useCallback, useLayoutEffect, useRef } from "react";
import { elementTranslation } from "./elementTranslation";

/** The minimum window before the anchor checks for a stable layout to settle. */
const DRAWER_SETTLE_MS = 700;

/** Read the purple header row and the tree element whose drawing the active row pins. */
function drawerAnchorOf(element: HTMLElement): {
  header: HTMLElement;
  tree: HTMLElement;
  screen: number;
  scroll: number;
  maxScroll: number;
} | null {
  const header = element.closest<HTMLElement>("[data-structure-header]");
  const tree = header?.closest<HTMLElement>(".structure-tree");
  const pane = header?.closest<HTMLElement>(".tab-pane");
  if (!header || !tree || !pane) return null;
  return {
    header,
    tree,
    screen: header.getBoundingClientRect().top,
    scroll: pane.scrollTop,
    maxScroll: pane.scrollHeight - pane.clientHeight,
  };
}

/** Return the capture function the drawer's row toggle calls for the active row. */
export function useDrawerRowAnchor(
  open: boolean,
  activeKey: string | null,
): (opener: HTMLElement | null) => void {
  const drawerAnchor = useRef<ReturnType<typeof drawerAnchorOf>>(null);
  // The pane narrows from the right, so the active row keeps its left edge. Rows above it
  // still grow taller as their cards reflow. A ResizeObserver on the tree shifts the drawing
  // after layout so the active header stays still, caps a positive shift at the scroll
  // available above the tree, and commits the applied shift to the scroll once layout stops.
  // The user's own scrolling is left alone while the drawer transition runs.
  useLayoutEffect(() => {
    const anchor = drawerAnchor.current;
    if (!anchor || !anchor.header.isConnected || !anchor.tree.isConnected)
      return;
    const pane = anchor.header.closest<HTMLElement>(".tab-pane");
    if (!pane) return;
    let observer: ResizeObserver | null = null;
    const pin = (): void => {
      if (
        !anchor.header.isConnected ||
        !anchor.tree.isConnected ||
        !pane.isConnected
      )
        return;
      const rect = anchor.header.getBoundingClientRect();
      const currentTransform = elementTranslation(anchor.tree).top;
      const layoutTop = rect.top + pane.scrollTop - currentTransform;
      const desired = anchor.screen + anchor.scroll - layoutTop;
      const paneRect = pane.getBoundingClientRect();
      const treeLayoutTop =
        anchor.tree.getBoundingClientRect().top - currentTransform;
      const treeOffset = treeLayoutTop - paneRect.top + pane.scrollTop;
      const allowedPositive = Math.max(0, pane.scrollTop - treeOffset);
      const transform =
        desired > 0 ? Math.min(desired, allowedPositive) : desired;
      anchor.tree.style.transform =
        Math.abs(transform) < 0.5 ? "" : `translateY(${transform}px)`;
    };
    const settle = (): void => {
      const applied = elementTranslation(anchor.tree).top;
      const currentMax = pane.scrollHeight - pane.clientHeight;
      const userScrolled = Math.abs(pane.scrollTop - anchor.scroll) > 1;
      const limit = open
        ? userScrolled
          ? currentMax
          : anchor.maxScroll
        : currentMax;
      const targetRaw = pane.scrollTop - applied;
      const target = Math.max(0, Math.min(targetRaw, limit));
      pane.scrollTop = target;
      const residual = target - targetRaw;
      anchor.tree.style.transform =
        residual < -0.5 ? `translateY(${residual}px)` : "";
      drawerAnchor.current = {
        header: anchor.header,
        tree: anchor.tree,
        screen: anchor.header.getBoundingClientRect().top,
        scroll: pane.scrollTop,
        maxScroll: anchor.maxScroll,
      };
      observer?.disconnect();
    };
    let previousLayout: number | null = null;
    let previousScrollHeight: number | null = null;
    let stableFrames = 0;
    let frame = 0;
    const started = performance.now();
    const checkSettle = (): void => {
      const rect = anchor.header.getBoundingClientRect();
      const currentTransform = elementTranslation(anchor.tree).top;
      const layoutTop = rect.top + pane.scrollTop - currentTransform;
      const scrollHeight = pane.scrollHeight;
      if (
        performance.now() - started >= DRAWER_SETTLE_MS &&
        previousLayout !== null &&
        previousScrollHeight !== null
      ) {
        if (
          Math.abs(layoutTop - previousLayout) <= 0.5 &&
          Math.abs(scrollHeight - previousScrollHeight) <= 0.5
        ) {
          stableFrames += 1;
        } else {
          stableFrames = 0;
        }
        if (stableFrames >= 2) {
          settle();
          return;
        }
      }
      previousLayout = layoutTop;
      previousScrollHeight = scrollHeight;
      frame = requestAnimationFrame(checkSettle);
    };
    observer = new ResizeObserver(() => pin());
    observer.observe(anchor.tree);
    frame = requestAnimationFrame(checkSettle);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [open, activeKey]);
  return useCallback((opener: HTMLElement | null) => {
    drawerAnchor.current = opener ? drawerAnchorOf(opener) : null;
  }, []);
}
