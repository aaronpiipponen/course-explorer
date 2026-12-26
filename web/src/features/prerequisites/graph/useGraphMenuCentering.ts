/** Phone viewport move that centers one graph node between the header and its open menu. */
import { useReactFlow } from "@xyflow/react";
import { useReducedMotion } from "../../../shared/useReducedMotion";

/**
 * Return the handler a node passes as the menu's `onMenuOpen`.
 *
 * On a phone the handler pans the graph so the node sits centered in the space the menu sheet
 * leaves. On any other surface it does nothing.
 */
export function useGraphMenuCentering(
  phone: boolean,
): (tile: HTMLElement, menu: HTMLElement) => void {
  const reducedMotion = useReducedMotion();
  const { getViewport, setViewport } = useReactFlow();
  return (tile, menu) => {
    if (!phone) return;
    const node = tile.closest<HTMLElement>(".react-flow__node");
    const panel = tile.closest<HTMLElement>(".graph-panel");
    if (!node || !panel) return;
    const nodeRect = node.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const header = document.querySelector<HTMLElement>(".prereq-phone-head");
    const headerBottom = header
      ? header.getBoundingClientRect().bottom
      : panelRect.top;
    const menuTop = Math.min(
      menu.getBoundingClientRect().top,
      panelRect.bottom,
    );
    const available = Math.max(0, menuTop - headerBottom);
    const targetY =
      available >= nodeRect.height + 8
        ? headerBottom + (available - nodeRect.height) / 2
        : headerBottom + 8;
    const viewport = getViewport();
    setViewport(
      {
        x:
          viewport.x +
          panelRect.left +
          panelRect.width / 2 -
          (nodeRect.left + nodeRect.width / 2),
        y: viewport.y + targetY - nodeRect.top,
        zoom: viewport.zoom,
      },
      { duration: reducedMotion ? 0 : 300 },
    );
  };
}
