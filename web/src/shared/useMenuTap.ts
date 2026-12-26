/** Tap-to-toggle menu handlers that close a menu that was open at pointer down. */
import { useRef } from "react";
import type { MouseEventHandler, PointerEventHandler } from "react";
import { useTapGuard } from "./course/useTapGuard";

/**
 * Return handlers that toggle a menu on a still tap and suppress the click after a drag.
 *
 * The handlers go on the trigger element and replace Radix's open-on-pointer-down, so the menu
 * opens on the click of a still tap. The open state at pointer down decides the tap: a menu that
 * was open when the pointer went down closes even when a pointer-down-outside handler already
 * closed it, so the click never reopens it. A click that carries `detail` 0 has no pointer
 * origin, native keyboard activation included, and toggles from the current open state.
 */
export function useMenuTap(
  open: boolean,
  onOpenChange: (open: boolean) => void,
): {
  onClick: MouseEventHandler<HTMLButtonElement>;
  onPointerDown: PointerEventHandler<HTMLButtonElement>;
  onPointerMove: PointerEventHandler<HTMLButtonElement>;
  onPointerCancel: PointerEventHandler<HTMLButtonElement>;
} {
  const wasOpen = useRef(false);
  const tap = useTapGuard<HTMLButtonElement>((event) => {
    const close = event.detail === 0 ? open : open || wasOpen.current;
    wasOpen.current = false;
    onOpenChange(!close);
  });
  return {
    onClick: tap.onClick,
    onPointerDown: (event) => {
      wasOpen.current = open;
      tap.onPointerDown(event);
      event.preventDefault();
    },
    onPointerMove: tap.onPointerMove,
    onPointerCancel: tap.onPointerCancel,
  };
}
