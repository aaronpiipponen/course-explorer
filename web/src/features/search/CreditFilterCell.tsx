/** One Search side's Credits filter cell over its stored pair and the supplied track ends. */
import type { CatalogueFilterOptions } from "../../api/types";
import { CreditRangeSlider } from "../../shared/CreditRangeSlider";
import { useWording } from "../../shared/useWording";
import { creditPatch, type CreditBounds, type SearchFilters } from "./filters";
import type { SearchSide } from "./state";

/** Render one Search side's Credits filter cell over its stored pair and the supplied track ends. */
export function CreditFilterCell({
  side,
  options,
  bounds,
  filters,
  onFiltersPreview,
  onFiltersChange,
}: {
  side: SearchSide;
  options: CatalogueFilterOptions;
  /** The showing side's Credits track ends. */
  bounds: CreditBounds;
  filters: SearchFilters;
  /** Reports the slider's pair while a handle moves, without storing it. */
  onFiltersPreview: (patch: Partial<SearchFilters>) => void;
  onFiltersChange: (patch: Partial<SearchFilters>) => void;
}) {
  const { t } = useWording();
  const low =
    side === "courses"
      ? (filters.courseCreditsMin ?? bounds.min)
      : (filters.moduleCreditsMin ?? bounds.min);
  const high =
    side === "courses"
      ? (filters.courseCreditsMax ?? bounds.max)
      : (filters.moduleCreditsMax ?? bounds.max);
  return (
    <div className="filter-cell filter-cell-credits">
      <CreditRangeSlider
        label={t("Credits")}
        min={bounds.min}
        max={bounds.max}
        step={Number(options.credit_filter_step)}
        low={low}
        high={high}
        onChange={(low, high) =>
          onFiltersPreview(creditPatch(side, low, high, bounds))
        }
        onCommit={(low, high) =>
          onFiltersChange(creditPatch(side, low, high, bounds))
        }
      />
    </div>
  );
}
