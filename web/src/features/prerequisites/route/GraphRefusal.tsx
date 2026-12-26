/** Shared refusal block for a prerequisite graph that is too large. */
import { useWebFeatures } from "../../../app/useWebFeatures";
import { useWording } from "../../../shared/useWording";

/** Render the too-large title, optional exact element line and the setting tip. */
export function GraphRefusal({
  elementCount = null,
  elementLimit = null,
}: {
  elementCount?: number | null;
  elementLimit?: number | null;
}) {
  const { language, t } = useWording();
  const { inference_enabled } = useWebFeatures();
  const locale = language === "fi" ? "fi-FI" : "en-US";
  return (
    <div className="graph-panel graph-refusal-panel">
      <div className="graph-refusal-body">
        <section className="graph-refusal" role="status">
          <b>{t("This prerequisite graph is too large to draw.")}</b>
          {elementCount !== null && (
            <p>
              <b>
                {t("{elements} elements, limit {limit}.", {
                  elements: elementCount.toLocaleString(locale),
                  limit: elementLimit?.toLocaleString(locale) ?? "—",
                })}
              </b>
            </p>
          )}
          <p className="graph-refusal-tip">
            {t(
              inference_enabled
                ? "Tip: turn off Recommended or Inferred, or turn on Active only, to shrink the graph."
                : "Tip: turn off Recommended, or turn on Active only, to shrink the graph.",
            )}
          </p>
        </section>
      </div>
    </div>
  );
}
