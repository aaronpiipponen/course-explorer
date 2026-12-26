/**
 * The motion button that opens a discovery row's menu and draws its card cells and meters.
 *
 * Course and module rows both render through it, so the row's arrival, pane-slide and layout
 * behavior is one path. The row's trigger props reach the button at the top level, so Radix's Slot
 * composes the row's handlers with the menu trigger's handlers.
 */
import { useContext, type ReactNode } from "react";
import { motion, type HTMLMotionProps } from "framer-motion";
import { PaneSlideContext } from "../../app/paneSlide";
import { useReducedMotion } from "../../shared/useReducedMotion";

/** Render one discovery row's trigger with its card cells, data attributes and meters. */
export function DiscoverRowButton({
  cardClassName,
  children,
  rowClassName,
  dataAttributes,
  meters,
  metersId,
  ...triggerProps
}: Omit<HTMLMotionProps<"button">, "children" | "className"> & {
  cardClassName: string;
  children: ReactNode;
  rowClassName: string;
  dataAttributes: Record<string, string>;
  meters: ReactNode;
  metersId: string;
}) {
  const reducedMotion = useReducedMotion();
  const paneSliding = useContext(PaneSlideContext);
  // The row rides its pane while the pane travels. Its own arrival belongs to a resting pane.
  const still = reducedMotion || paneSliding;
  return (
    <motion.button
      {...triggerProps}
      {...dataAttributes}
      className={rowClassName}
      layout={!still}
      initial={still ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={still ? { duration: 0 } : { duration: 0.25 }}
      aria-describedby={meters ? metersId : undefined}
    >
      <span className={cardClassName}>{children}</span>
      {meters}
    </motion.button>
  );
}
