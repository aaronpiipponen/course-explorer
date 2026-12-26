/** One disclosure button that opens one search side's filter list. */
import type { Ref } from "react";
import { SLIDERS_ICON } from "../../shared/icons";
import { useWording } from "../../shared/useWording";

/**
 * Render the bar's filter disclosure with its set-filter count.
 *
 * The desktop button shows **Filters**. The phone button shows the shared sliders mark. Above
 * zero the accessible name names the count.
 */
export function FilterButton({
  open,
  count,
  buttonRef,
  onClick,
  compact = false,
}: {
  open: boolean;
  count: number;
  buttonRef?: Ref<HTMLButtonElement>;
  onClick: () => void;
  /** Render the phone's icon-only button instead of the desktop label. */
  compact?: boolean;
}) {
  const { t } = useWording();
  return (
    <button
      ref={buttonRef}
      type="button"
      className={`filter-button${compact ? " filter-button-compact phone-options-trigger" : ""}${open ? " open" : ""}`}
      aria-expanded={open}
      aria-label={
        count > 0 ? t("Filters ({count} set)", { count }) : t("Filters")
      }
      onClick={onClick}
    >
      {compact ? SLIDERS_ICON : <span>{t("Filters")}</span>}
      {count > 0 && (
        <span className="filter-count" aria-hidden="true">
          {count}
        </span>
      )}
    </button>
  );
}
