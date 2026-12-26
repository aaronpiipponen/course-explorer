/** Backend-ordered discovery result tiers with loading and empty states. */
import type { DiscoverState } from "./state";
import type {
  ModuleType,
  NextCoursesReport,
  RecommendedModule,
  SimilarityRecommendation,
} from "../../api/types";
import { emptyResultsText } from "../../shared/emptyResults";
import { ErrorNotice } from "../../shared/ErrorNotice";
import type { UiTextKey } from "../../shared/wording";
import { useWording } from "../../shared/useWording";
import { DiscoverModuleList } from "./DiscoverModuleList";
import { DiscoverResultRow } from "./DiscoverResultRow";

/** Render discovery loading, error, empty and result states. */
export function DiscoverResults({
  next,
  similarity,
  modules,
  moduleType,
  list,
  basis,
  requested,
  selectedFilter,
  selectedCourseIds,
  loading,
  error,
  hasBasis,
  leaving,
  pending,
  narrowing,
}: {
  next: NextCoursesReport | null;
  similarity: readonly SimilarityRecommendation[];
  modules: readonly RecommendedModule[];
  moduleType: ModuleType | null;
  /** The list whose rows are on screen, which stays until the requested list answers. */
  list: DiscoverState["list"];
  /** The basis the empty list asks the user to fill. */
  basis: DiscoverState["basis"];
  /** The list the user asked for, named by the loading line. */
  requested: DiscoverState["list"];
  selectedFilter: DiscoverState["selectedFilter"];
  selectedCourseIds: readonly string[];
  loading: boolean;
  error: Error | null;
  hasBasis: boolean;
  /** Whether the staged view is still settling before its replacement commits. */
  leaving: boolean;
  /** Whether a local filter differs from the filter the staged view was built with. */
  pending: boolean;
  /** The filters currently narrowing the list, named by their wording keys. */
  narrowing: readonly UiTextKey[];
}) {
  const { language, t } = useWording();
  if (!hasBasis)
    return (
      <p className="discover-empty">
        {t(
          basis === "custom"
            ? "Add a course to the custom basis to get suggestions."
            : "Select or complete courses in any tab to get suggestions.",
        )}
      </p>
    );
  const selected = new Set(selectedCourseIds);
  const keepSelected = (groupId: string) =>
    selectedFilter === "any" ||
    (selectedFilter === "selected"
      ? selected.has(groupId)
      : !selected.has(groupId));
  const nextRows = (next?.results ?? []).filter((result) =>
    keepSelected(result.course.group_id),
  );
  const similarityRows = similarity.filter((result) =>
    keepSelected(result.course.group_id),
  );
  const held =
    list === "next"
      ? nextRows.length > 0
      : list === "recommended"
        ? similarityRows.length > 0
        : modules.length > 0;
  // The line names the list the user asked for, which can differ from the held rows on screen.
  const calculating = t(
    requested === "next"
      ? "Calculating next courses…"
      : requested === "recommended"
        ? "Calculating recommendations…"
        : "Calculating recommended modules…",
  );
  // A held answer stays on screen, dimmed, while a new one loads. The skeleton shows only when no
  // answer is held.
  if (!error && (loading || leaving || pending) && !held)
    return (
      <div className="discover-loading">
        {loading && (
          <p className="discover-status-hidden" role="status">
            {calculating}
          </p>
        )}
        <div className="discover-skeleton-list" aria-hidden="true">
          {Array.from({ length: 6 }, (_, index) => (
            <div className="discover-skeleton" key={index} />
          ))}
        </div>
      </div>
    );
  if (error) return <ErrorNotice error={error} language={language} />;

  if (list === "next" || list === "recommended") {
    const empty =
      list === "next" ? nextRows.length === 0 : similarityRows.length === 0;
    if (empty)
      return (
        <p className="discover-empty">
          {emptyResultsText(language, narrowing) ??
            t("No course matches these options.")}
        </p>
      );
  }

  return (
    <>
      {loading && (
        <p className="discover-status-hidden" role="status">
          {calculating}
        </p>
      )}
      <div className="discover-results">
        {list === "next" && next && nextRows.length > 0 && (
          <section aria-label={t("Next courses")}>
            <div className="discover-tier-row">
              <h2 className="discover-tier">
                <span aria-hidden="true">{"// "}</span>
                {t("next courses · {count}", { count: nextRows.length })}
              </h2>
              {next.uses_assumed_credits && (
                <p className="discover-tier-note">
                  <span className="assumed-note">
                    {t("Assumed credits used")}
                  </span>
                </p>
              )}
            </div>
            <div className="discover-result-list">
              {nextRows.map((result) => (
                <DiscoverResultRow
                  key={result.course.group_id}
                  kind="next"
                  result={result}
                  mode={next.mode}
                />
              ))}
            </div>
          </section>
        )}
        {list === "recommended" && similarityRows.length > 0 && (
          <section aria-label={t("Recommended for you")}>
            <div className="discover-tier-row">
              <h2 className="discover-tier">
                <span aria-hidden="true">{"// "}</span>
                {t("recommended for you · {count}", {
                  count: similarityRows.length,
                })}
              </h2>
              <p className="discover-tier-note">
                {t(
                  "Similarity analysis is based on official teaching text and derived translations",
                )}
              </p>
            </div>
            <div className="discover-result-list">
              {similarityRows.map((result) => (
                <DiscoverResultRow
                  key={result.course.group_id}
                  kind="similarity"
                  result={result}
                />
              ))}
            </div>
          </section>
        )}
        {list === "recommended_modules" && (
          <DiscoverModuleList
            results={modules}
            moduleType={moduleType}
            narrowing={narrowing}
            pending={pending}
          />
        )}
      </div>
    </>
  );
}
