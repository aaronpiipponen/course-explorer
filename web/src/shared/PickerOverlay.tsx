/** Shared animated overlay for course and structure-root substring pickers. */
import { useEffect, type ReactNode } from "react";
import { isUnhandledEscape } from "./escape";
import { useWording } from "./useWording";
import { usePhoneTabsOnClose } from "./usePhoneTabsOnClose";

/** Render the shared overlay around one course or structure-root picker. */
export function PickerOverlay({
  open,
  onClose,
  eyebrow,
  anchorClassName,
  cardClassName,
  actions,
  children,
}: {
  open: boolean;
  onClose: () => void;
  eyebrow: string;
  /** Class of a wrapper around the picker alone, which supplies its containing block. */
  anchorClassName?: string;
  /** Extra class on the picker card, for a surface that owns its own height. */
  cardClassName?: string;
  /** Controls shown in the header beside the close button. */
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useWording();
  usePhoneTabsOnClose(open);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Element &&
        !event.target.closest(".root-picker") &&
        !event.target.closest('[role="dialog"], .dialog-scrim')
      )
        onClose();
    };
    const arrows = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight")
        event.stopImmediatePropagation();
    };
    const keys = (event: KeyboardEvent) => {
      if (!isUnhandledEscape(event)) return;
      // An open confirmation owns Escape, so dismissing it keeps the picker for the next pick.
      if (document.querySelector('[role="dialog"]')) return;
      event.stopPropagation();
      onClose();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", arrows, true);
    document.addEventListener("keydown", keys);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", arrows, true);
      document.removeEventListener("keydown", keys);
    };
  }, [open, onClose]);
  const picker = (
    <div
      className={`root-picker${open ? " open" : ""}`}
      aria-hidden={!open}
      inert={!open}
    >
      <section
        className={`root-picker-card${cardClassName ? ` ${cardClassName}` : ""}`}
      >
        <div className={`root-picker-top${actions ? " has-actions" : ""}`}>
          <span className="compare-eyebrow">{eyebrow}</span>
          <div className="root-picker-actions">
            {actions}
            <button type="button" className="pill-btn" onClick={onClose}>
              {t("Close")}
            </button>
          </div>
        </div>
        {children}
      </section>
    </div>
  );
  return (
    <>
      <div
        className={`root-picker-scrim${open ? " open" : ""}`}
        aria-hidden="true"
      />
      {anchorClassName ? (
        <div className={anchorClassName}>{picker}</div>
      ) : (
        picker
      )}
    </>
  );
}
