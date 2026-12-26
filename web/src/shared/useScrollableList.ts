/** Marks one scroll owner with data-scrollable while its content exceeds its height. */
import { useLayoutEffect, type DependencyList, type RefObject } from "react";

/**
 * Mark the scroll owner so a list can pad its scrollbar gutter only while it scrolls.
 *
 * The referenced `list` supplies the content whose first child is observed. When `scrollElement`
 * is supplied it receives `data-scrollable` and is observed instead of `list`.
 */
export function useScrollableList(
  list: RefObject<HTMLElement | null>,
  deps: DependencyList,
  scrollElement?: HTMLElement | null,
) {
  useLayoutEffect(() => {
    const content = list.current;
    if (!content) return;
    const element = scrollElement ?? content;
    const update = () => {
      element.dataset.scrollable =
        element.scrollHeight > element.clientHeight + 1 ? "true" : "false";
    };
    update();
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(element);
    const first = content.firstElementChild;
    if (first instanceof Element) observer?.observe(first);
    return () => observer?.disconnect();
  }, deps);
}
