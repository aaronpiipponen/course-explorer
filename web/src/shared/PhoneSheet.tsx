/** One bottom sheet above the phone tab bar, shared by the pane option surfaces. */
import { useContext, useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { PaneSlideContext } from "../app/paneSlide";
import { useWording } from "./useWording";
import {
  PHONE_RISE_EASE,
  PHONE_RISE_SECONDS,
  usePhoneSurfaceClosing,
} from "./phoneMotion";
import { usePhoneTabsOnClose } from "./usePhoneTabsOnClose";
import { useReducedMotion } from "./useReducedMotion";
import { isUnhandledEscape } from "./escape";
import "./phone-sheet.css";

/**
 * Render one pane-level sheet over the phone tab bar.
 *
 * The portal keeps the fixed surface independent of the tab pane's transition transform. The
 * sheet owns the Escape listener and reports each close reason to its caller: a leaving pane
 * closes it with `"leave"` without requesting focus, and a dismissal closes it with `"dismiss"` so
 * the caller can restore focus to its trigger. Nothing renders while the sheet is closed.
 */
export function PhoneSheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: (reason: "dismiss" | "leave") => void;
  children: ReactNode;
}) {
  const { t } = useWording();
  const reducedMotion = useReducedMotion();
  const paneSliding = useContext(PaneSlideContext);
  usePhoneTabsOnClose(open);
  usePhoneSurfaceClosing(open);
  useEffect(() => {
    // A tab change leaves the sheet's pane, so close it while the pane can still run its exit.
    if (paneSliding && open) onClose("leave");
  }, [open, onClose, paneSliding]);
  useEffect(() => {
    if (!open) return;
    const keydown = (event: KeyboardEvent) => {
      if (isUnhandledEscape(event)) onClose("dismiss");
    };
    document.addEventListener("keydown", keydown);
    return () => document.removeEventListener("keydown", keydown);
  }, [open, onClose]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="phone-sheet-scrim"
            aria-hidden="true"
            onClick={() => onClose("dismiss")}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: reducedMotion ? 0 : PHONE_RISE_SECONDS,
              ease: PHONE_RISE_EASE,
            }}
          />
          <motion.section
            className="phone-sheet"
            role="dialog"
            aria-label={title}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{
              duration: reducedMotion ? 0 : PHONE_RISE_SECONDS,
              ease: PHONE_RISE_EASE,
            }}
          >
            <header className="phone-sheet-head">
              <b>{title}</b>
              <button
                className="pill-btn"
                type="button"
                onClick={() => onClose("dismiss")}
              >
                {t("Close")}
              </button>
            </header>
            {children}
          </motion.section>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}
