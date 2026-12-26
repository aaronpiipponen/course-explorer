/** Animates a content-sized block's height when its contents change. */
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/**
 * Render one block whose height animates to its content's new height.
 *
 * The first measurement applies without animation, because a height that starts at `auto` has no
 * previous pixel value to animate from. Later changes animate through the shared curve, unless a
 * caller supplies `animateKey`: then only that key's changes animate and other content changes
 * resize at once, so a control the user is resizing is never clipped by the animation.
 */
export function AnimatedHeight({
  children,
  animateKey,
}: {
  children: ReactNode;
  /** The value whose change animates the height. Omit it to animate every content change. */
  animateKey?: unknown;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  const previousKey = useRef(animateKey);
  useLayoutEffect(() => {
    const element = inner.current;
    if (!element) return;
    const measure = () => {
      const next = element.offsetHeight;
      const animates =
        animateKey === undefined || previousKey.current !== animateKey;
      previousKey.current = animateKey;
      if (!animates && outer.current) {
        const box = outer.current;
        box.style.transition = "none";
        setHeight(next);
        requestAnimationFrame(() => {
          box.style.transition = "";
        });
        return;
      }
      setHeight(next);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [animateKey]);
  return (
    <div
      ref={outer}
      className="animated-height"
      style={height === null ? undefined : { height }}
    >
      <div ref={inner}>{children}</div>
    </div>
  );
}
