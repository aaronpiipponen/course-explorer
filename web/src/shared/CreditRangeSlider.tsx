/** One shared two-handle credit range slider for the search filter lists. */
import { useState } from "react";
import { formatCredits } from "../features/structure/presentation";
import { useWording } from "./useWording";
import "./filter-controls.css";

/**
 * Render one labeled credit range with a visible current range.
 *
 * Both handles are native range inputs in the tab order, and each handle is capped by the other so
 * the pair never crosses. While a handle moves, `onChange` reports the pair live and the slider
 * shows that draft. `onCommit` reports the pair once, when a handle is released, a key is lifted or
 * a handle loses focus. The caller owns the stored value.
 */
export function CreditRangeSlider({
  label,
  min,
  max,
  step,
  low,
  high,
  onChange,
  onCommit,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  low: number;
  high: number;
  onChange: (low: number, high: number) => void;
  onCommit: (low: number, high: number) => void;
}) {
  const { t } = useWording();
  const [draft, setDraft] = useState<{ low: number; high: number } | null>(
    null,
  );
  const shownLow = draft?.low ?? low;
  const shownHigh = draft?.high ?? high;
  const change = (nextLow: number, nextHigh: number) => {
    setDraft({ low: nextLow, high: nextHigh });
    onChange(nextLow, nextHigh);
  };
  const commit = () => {
    if (draft === null) return;
    setDraft(null);
    onCommit(draft.low, draft.high);
  };
  const span = max > min ? max - min : 1;
  const lowPercent = ((shownLow - min) / span) * 100;
  const highPercent = ((shownHigh - min) / span) * 100;
  const range = `${t("{value} cr", { value: formatCredits(shownLow) })} – ${t(
    "{value} cr",
    {
      value: formatCredits(shownHigh),
    },
  )}`;
  const frontHandle = shownLow === max;
  return (
    <div className="credit-range" role="group" aria-label={label}>
      <div className="credit-range-head">
        <span>{label}</span>
        <span className="credit-range-value">{range}</span>
      </div>
      <div className="credit-range-track">
        <span className="credit-range-rail" aria-hidden="true" />
        <div className="credit-range-line" aria-hidden="true">
          <span
            className="credit-range-fill"
            style={{ left: `${lowPercent}%`, right: `${100 - highPercent}%` }}
          />
        </div>
        <input
          type="range"
          className={frontHandle ? "front-handle" : undefined}
          aria-label={t("Minimum credits")}
          min={min}
          max={max}
          step={step}
          value={shownLow}
          onChange={(event) =>
            change(Math.min(Number(event.target.value), shownHigh), shownHigh)
          }
          onPointerUp={commit}
          onKeyUp={commit}
          onBlur={commit}
        />
        <input
          type="range"
          aria-label={t("Maximum credits")}
          min={min}
          max={max}
          step={step}
          value={shownHigh}
          onChange={(event) =>
            change(shownLow, Math.max(Number(event.target.value), shownLow))
          }
          onPointerUp={commit}
          onKeyUp={commit}
          onBlur={commit}
        />
      </div>
    </div>
  );
}
