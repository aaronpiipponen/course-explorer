/** Backend-ordered search result framing and memoized contiguous tier presentation. */
import { memo, useCallback, useMemo, useRef, useState } from "react";
import type { SearchMethod } from "../../api/types";
import { useWording } from "../../shared/useWording";
import { searchMethodLabel, type UiTextKey } from "../../shared/wording";
import { emptyResultsText } from "../../shared/emptyResults";
import { useWebFeatures } from "../../app/useWebFeatures";
import { CourseCard } from "../../shared/course/CourseCard";
import { SearchTierList, type SearchTierListHandle } from "./SearchTierList";
import type { SearchTierRow } from "./SearchTierList";
import { SearchCount } from "./SearchCount";
import { ModuleResultRow } from "./ModuleResultRow";
import type { SearchSideReport } from "./useSearch";

/** One run of results that share a first match source and the rows it draws. */
type RowTier = { method: SearchMethod; rows: SearchTierRow[] };

/** Group contiguous results by the first method that matched them. */
function groupTiers<T extends { match_sources: readonly SearchMethod[] }>(
  results: readonly T[],
): { method: SearchMethod; results: T[] }[] {
  const tiers: { method: SearchMethod; results: T[] }[] = [];
  for (const result of results) {
    const method = result.match_sources[0];
    const previous = tiers.at(-1);
    if (previous?.method === method) previous.results.push(result);
    else tiers.push({ method, results: [result] });
  }
  return tiers;
}

function SearchResultsView({
  report,
  answer,
  loading,
  scrollElement,
  narrowing,
  onModuleMenuOpen,
}: {
  /** The filtered report the list shows. */
  report: SearchSideReport | null;
  /** The unfiltered server answer, whose identity changes only with a new search. */
  answer: SearchSideReport | null;
  loading: boolean;
  scrollElement: HTMLElement | null;
  /** The filters currently narrowing the side, named by their wording keys. */
  narrowing: readonly UiTextKey[];
  onModuleMenuOpen: () => void;
}) {
  const { language, t } = useWording();
  const { embeddings_enabled } = useWebFeatures();
  const [rowEstimate, setRowEstimate] = useState<number | null>(null);
  const shareRowHeight = useCallback(
    (height: number) => setRowEstimate(height),
    [],
  );
  const handles = useRef(new Map<number, SearchTierListHandle>());
  const [entrance, setEntrance] = useState<{
    answer: SearchSideReport | null;
    drawn: Partial<Record<SearchSideReport["side"], SearchSideReport>>;
    serial: number;
    entering: boolean;
  }>({ answer: null, drawn: {}, serial: 0, entering: false });
  // The list animates only for a new server answer, so a filter that adds or removes rows keeps
  // the tiers mounted, and a flip to a side whose answer was already drawn plays no entrance.
  if (answer !== entrance.answer) {
    const entering = answer !== null && entrance.drawn[answer.side] !== answer;
    setEntrance({
      answer,
      drawn:
        answer !== null && entering
          ? { ...entrance.drawn, [answer.side]: answer }
          : entrance.drawn,
      serial:
        answer !== null && entering ? entrance.serial + 1 : entrance.serial,
      entering,
    });
  }
  const tiers = useMemo<RowTier[]>(() => {
    if (!report) return [];
    if (report.side === "courses")
      return groupTiers(report.report.results).map((tier) => ({
        method: tier.method,
        rows: tier.results.map((result) => ({
          key: result.course.group_id,
          render: (state) => (
            <CourseCard
              course={result.course}
              matchSources={result.match_sources}
              cardClassName="compact-result-card result-columns"
              isFirst={state.isFirst}
              isLast={state.isLast}
              onInteractionChange={state.onInteractionChange}
            />
          ),
        })),
      }));
    return groupTiers(report.report.results).map((tier) => ({
      method: tier.method,
      rows: tier.results.map((result) => ({
        key: result.module.source_version_id,
        render: (state) => (
          <ModuleResultRow
            result={result}
            isFirst={state.isFirst}
            isLast={state.isLast}
            onInteractionChange={state.onInteractionChange}
            onMenuOpen={onModuleMenuOpen}
          />
        ),
      })),
    }));
  }, [report, onModuleMenuOpen]);

  if (loading)
    return (
      <section
        className="search-results results"
        aria-label={t("Search results")}
        aria-busy="true"
      >
        <div className="list search-list" aria-hidden="true">
          {Array.from({ length: 5 }, (_, index) => (
            <div className="search-skeleton dskel" key={index} />
          ))}
        </div>
      </section>
    );
  if (!report) return null;
  const count = report.report.results.length;
  const noun =
    report.side === "courses"
      ? t(count === 1 ? "course" : "courses")
      : t(count === 1 ? "module or programme" : "modules and programmes");
  return (
    <section
      className="search-results results"
      aria-label={t("Search results")}
      aria-busy={loading}
      data-entering={entrance.entering || undefined}
      onAnimationEnd={(event) => {
        if (event.animationName === "search-results-in")
          setEntrance((current) =>
            current.entering ? { ...current, entering: false } : current,
          );
      }}
    >
      {embeddings_enabled && !report.report.semantic_available && (
        <p className="search-semantic-notice" role="status">
          {t(
            "Semantic search is unavailable. Showing matches by code and name only.",
          )}
        </p>
      )}
      <div className="head">
        <div className="eyebrow">
          <SearchCount count={count} noun={noun} />
        </div>
      </div>
      {count === 0 ? (
        <div className="empty2 search-empty" key={entrance.serial}>
          {emptyResultsText(language, narrowing) ??
            t(
              report.side === "courses"
                ? "No courses match this search."
                : "No programmes or modules match this search.",
            )}
        </div>
      ) : (
        tiers.map((tier, index) => (
          <section
            className="search-tier-group"
            // The method's occurrence keeps the key stable when another tier leaves.
            key={`${report.side}-${tier.method}-${tiers.slice(0, index).filter((earlier) => earlier.method === tier.method).length}-${entrance.serial}`}
          >
            <div className="tier eyebrow">
              // {searchMethodLabel(tier.method, language)}
            </div>
            <SearchTierList
              ref={(handle) => {
                if (handle) handles.current.set(index, handle);
                else handles.current.delete(index);
              }}
              method={tier.method}
              rows={tier.rows}
              scrollElement={scrollElement}
              rowEstimate={rowEstimate ?? undefined}
              onRowHeight={index === 0 ? shareRowHeight : undefined}
              onBoundaryFocus={(direction) => {
                const adjacent = handles.current.get(index + direction);
                if (!adjacent) return false;
                adjacent.focusRow(
                  direction > 0 ? 0 : adjacent.count - 1,
                  direction < 0,
                );
                return true;
              }}
            />
          </section>
        ))
      )}
    </section>
  );
}

/** Render the grouped search tiers of the showing side's report. */
export const SearchResults = memo(SearchResultsView);
