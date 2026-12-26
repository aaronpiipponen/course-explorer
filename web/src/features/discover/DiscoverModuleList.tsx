/**
 * The Recommended modules list over the held report and the open profile's structure.
 *
 * The list reads the complete report, then leaves out every module the profile's structure holds at
 * any depth and every module of another type than the chosen one. It renders only while the module
 * list is showing, from the structure session the pane mounts.
 */
import type { ModuleType, RecommendedModule } from "../../api/types";
import { emptyResultsText } from "../../shared/emptyResults";
import { ErrorNotice } from "../../shared/ErrorNotice";
import type { UiTextKey } from "../../shared/wording";
import { useWording } from "../../shared/useWording";
import { useModuleStructure } from "../structure/ModuleStructureHost";
import { DiscoverModuleRow } from "./DiscoverModuleRow";

/** Render the module list's loading, error, empty and result states. */
export function DiscoverModuleList({
  results,
  moduleType,
  narrowing,
  pending,
}: {
  results: readonly RecommendedModule[];
  moduleType: ModuleType | null;
  /** The filters currently narrowing the list, named by their wording keys. */
  narrowing: readonly UiTextKey[];
  /** Whether a local filter differs from the filter the held report was drawn with. */
  pending: boolean;
}) {
  const { language, t } = useWording();
  const structure = useModuleStructure();
  const skeleton = (
    <div className="discover-skeleton-list" aria-hidden="true">
      {Array.from({ length: 4 }, (_, index) => (
        <div className="discover-skeleton" key={index} />
      ))}
    </div>
  );
  if (structure === null || structure.loading) return skeleton;
  if (structure.error)
    return <ErrorNotice error={structure.error} language={language} />;
  const typeRows = results.filter(
    (result) => moduleType === null || result.module.module_type === moduleType,
  );
  const rows = typeRows.filter(
    (result) => structure.place(result.module.group_id).kind === "absent",
  );
  const emptyText =
    results.length === 0
      ? (emptyResultsText(
          language,
          narrowing.filter((key) => key !== "Type"),
        ) ?? t("No module is close enough to your basis to be recommended."))
      : typeRows.length === 0
        ? (emptyResultsText(language, narrowing) ??
          t("No module matches these options."))
        : t("The closest modules are already in your structure of studies.");
  if (rows.length === 0) {
    if (pending) return skeleton;
    return <p className="discover-empty">{emptyText}</p>;
  }
  return (
    <section aria-label={t("Recommended modules")}>
      <div className="discover-tier-row">
        <h2 className="discover-tier">
          <span aria-hidden="true">{"// "}</span>
          {t("recommended modules · {count}", { count: rows.length })}
        </h2>
        <p className="discover-tier-note">
          {t(
            "Similarity analysis is based on official teaching text and derived translations",
          )}
        </p>
      </div>
      <div className="discover-result-list">
        {rows.map((result) => (
          <DiscoverModuleRow key={result.module.group_id} result={result} />
        ))}
      </div>
    </section>
  );
}
