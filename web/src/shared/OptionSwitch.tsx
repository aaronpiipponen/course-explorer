/** Shared measured sliding switch over a fixed set of options. */
import { useCallback, useRef } from "react";
import {
  applySelectionGeometry,
  useSelectionGeometry,
} from "./selectionGeometry";

/**
 * Render one measured sliding switch over the supplied options, with an optional hover title set
 * on each option button.
 */
export function OptionSwitch({
  labels,
  selectedIndex,
  onChange,
  ariaLabel,
  className,
  title,
}: {
  labels: readonly string[];
  selectedIndex: number;
  onChange: (index: number) => void;
  ariaLabel: string;
  className?: string;
  /** Hover text applied directly to each option button. */
  title?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const options = useRef<(HTMLButtonElement | null)[]>([]);
  // Translated labels change the option widths, so re-measure when they change.
  const labelKey = labels.join("\u0000");
  const measure = useCallback(() => {
    applySelectionGeometry(root.current, options.current[selectedIndex]);
  }, [selectedIndex, labelKey]);
  useSelectionGeometry(measure);
  return (
    <div
      className={`activity-switch${className ? ` ${className}` : ""}`}
      ref={root}
      role="group"
      aria-label={ariaLabel}
    >
      {labels.map((label, index) => {
        const selected = selectedIndex === index;
        return (
          <button
            key={label}
            ref={(element) => {
              options.current[index] = element;
            }}
            type="button"
            title={title}
            aria-pressed={selected}
            className={selected ? "on" : ""}
            onClick={() => {
              if (!selected) onChange(index);
            }}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
