/** Place an open desktop course menu that fits neither below nor above its course. */
import { isScrollContainer } from "./revealCourseCard";

/** The menu's distance from its course in pixels, shared with the menu's `sideOffset`. */
export const COURSE_MENU_GAP = 3;

/**
 * Keep every action of one open course menu reachable until the returned cleanup runs.
 *
 * A menu that fits below or above its course is left to the popper, and nothing is written. A menu
 * that fits on neither side but in the window rests against the window edge of the side it was on.
 * A menu taller than the window starts at the top of the window inside its popper wrapper, which
 * scrolls. The page and the wrapper then move by the same distance, and the wrapper alone moves
 * where the page has no scroll room.
 */
export function placeCourseMenu(
  menu: HTMLElement,
  getTrigger: () => HTMLElement | null,
): () => void {
  const wrapper = menu.parentElement!;
  let edge: "top" | "bottom" | null = null;
  let courseTop = 0;
  let menuScroll = 0;
  let windowHeight = 0;
  let menuHeight = 0;
  let frame = 0;
  const place = () => {
    frame = requestAnimationFrame(place);
    const trigger = getTrigger();
    const width = menu.offsetWidth;
    const { height } = menu.getBoundingClientRect();
    // A closing menu keeps its place, and a menu without a size is not drawn yet.
    if (!trigger || height === 0 || menu.dataset.state === "closed") return;
    const { clientWidth, clientHeight } = document.documentElement;
    const course = trigger.getBoundingClientRect();
    const below = course.bottom + COURSE_MENU_GAP + height - clientHeight;
    const above = COURSE_MENU_GAP + height - course.top;
    const tall = height > clientHeight;
    if (!tall && (below <= 0 || above <= 0)) {
      edge = below <= 0 ? "bottom" : "top";
      delete wrapper.dataset.courseMenu;
      return;
    }
    edge ??= below <= above ? "bottom" : "top";
    // A window that changes its height clamps the wrapper's scroll, which is no scroll by the user.
    const follows =
      wrapper.dataset.courseMenu === "tall" && windowHeight === clientHeight;
    const left = Math.max(
      0,
      Math.min(course.left + course.width / 2 - width / 2, clientWidth - width),
    );
    // The place at the bottom edge rounds up the screen, so no part of the menu is below the window.
    const top =
      tall || edge === "top"
        ? 0
        : Math.floor((clientHeight - height) * devicePixelRatio) /
          devicePixelRatio;
    wrapper.style.setProperty("--course-menu-left", `${snap(left)}px`);
    wrapper.style.setProperty("--course-menu-top", `${top}px`);
    wrapper.dataset.courseMenu = tall ? "tall" : "edge";
    if (!tall) return;
    if (follows) {
      // A menu that gets shorter clamps the wrapper's scroll, which is no scroll by the user either.
      const shorter = menu.offsetHeight < menuHeight;
      const moved = shorter ? 0 : wrapper.scrollTop - menuScroll;
      wrapper.scrollTop += courseTop - course.top;
      const area = scrollArea(trigger);
      if (moved !== 0 && area) area.scrollTop += moved;
    }
    windowHeight = clientHeight;
    menuHeight = menu.offsetHeight;
    menuScroll = wrapper.scrollTop;
    courseTop = trigger.getBoundingClientRect().top;
  };
  const wheel = (event: WheelEvent) => {
    if (
      wrapper.dataset.courseMenu !== "tall" ||
      event.defaultPrevented ||
      event.ctrlKey ||
      !(event.target instanceof Element) ||
      menu.contains(event.target) ||
      wheelScrolls(event.target, event.deltaY)
    )
      return;
    wrapper.scrollTop += event.deltaY;
  };
  frame = requestAnimationFrame(place);
  window.addEventListener("wheel", wheel, { passive: true });
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("wheel", wheel);
    delete wrapper.dataset.courseMenu;
    wrapper.style.removeProperty("--course-menu-left");
    wrapper.style.removeProperty("--course-menu-top");
  };
}

/** Round to a device pixel, as the popper rounds its own position. */
function snap(value: number): number {
  return Math.round(value * devicePixelRatio) / devicePixelRatio;
}

/** Return the nearest ancestor that scrolls, or null. */
function scrollArea(element: Element): HTMLElement | null {
  let area = element.parentElement;
  while (area && !isScrollContainer(area)) area = area.parentElement;
  return area;
}

/**
 * Report whether the browser scrolls something for a wheel step over `element`.
 *
 * A box with `overscroll-behavior: contain` keeps the step to itself, also while it has no scroll
 * room.
 */
function wheelScrolls(element: Element, delta: number): boolean {
  for (let box: Element | null = element; box; box = box.parentElement) {
    const { overflowY, overscrollBehaviorY } = getComputedStyle(box);
    if (overflowY !== "auto" && overflowY !== "scroll") continue;
    const room =
      delta > 0
        ? box.scrollHeight - box.clientHeight - box.scrollTop
        : box.scrollTop;
    if (room >= 1) return true;
    if (overscrollBehaviorY !== "auto") return false;
  }
  return false;
}
