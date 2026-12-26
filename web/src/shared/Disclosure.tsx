/** Animated, inert-aware disclosure shared by stacked graph panels. */
import { useLayoutEffect, useState, type ReactNode } from "react";
import { useReducedMotion } from "./useReducedMotion";

/** Render one animated disclosure panel that stays inert while closed. */
export function Disclosure({
  open,
  className,
  clipClassName,
  instant = false,
  children,
}: {
  open: boolean;
  className?: string;
  /** Extra class on the clipped content, for example a shared scrollbar. */
  clipClassName?: string;
  /** Take the open or closed frame without an animation, for a surface that moves it itself. */
  instant?: boolean;
  children: ReactNode;
}) {
  const reducedMotion = useReducedMotion();
  const [animation, setAnimation] = useState({ open, animating: false });
  // The open commit carries the animation flag, so the base transition starts in that commit.
  if (animation.open !== open)
    setAnimation({ open, animating: !instant && !reducedMotion });
  useLayoutEffect(() => {
    // A suppressed transition never fires transitionend, so the flag clears on the preference
    // itself while an open change keeps the panel unanimated.
    if (instant || reducedMotion)
      setAnimation((current) =>
        current.animating ? { ...current, animating: false } : current,
      );
  }, [instant, reducedMotion]);
  return (
    <div
      className={`disclosure${open ? " open" : ""}${animation.animating ? " anim" : ""}${instant ? " instant" : ""}${className ? ` ${className}` : ""}`}
      inert={!open}
      onTransitionEnd={(event) => {
        if (
          event.target === event.currentTarget &&
          event.propertyName === "grid-template-rows"
        )
          setAnimation((current) => ({ ...current, animating: false }));
      }}
    >
      <div className={`panelclip${clipClassName ? ` ${clipClassName}` : ""}`}>
        {children}
      </div>
    </div>
  );
}
