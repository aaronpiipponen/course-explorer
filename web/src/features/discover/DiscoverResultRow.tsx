/** Shared course card paired with report-owned next-course or similarity meters. */
import { useId } from "react";
import type {
  NextCourseResult,
  NextCoursesReport,
  SimilarityRecommendation,
} from "../../api/types";
import { CourseCard } from "../../shared/course/CourseCard";
import { useWording } from "../../shared/useWording";
import { DiscoverMeter } from "./DiscoverMeter";
import { DiscoverRowButton } from "./DiscoverRowButton";

/** Render one next-course or similarity discovery result. */
export function DiscoverResultRow(
  props:
    | {
        kind: "next";
        result: NextCourseResult;
        mode: NextCoursesReport["mode"];
      }
    | {
        kind: "similarity";
        result: SimilarityRecommendation;
      },
) {
  const { t } = useWording();
  const { result } = props;
  const metersId = useId();
  const noCoverage = props.kind === "next" && props.mode === "all";
  const meters =
    props.kind === "next" ? (
      props.mode === "all" ? null : (
        <span className="discover-result-meters" id={metersId}>
          {props.result.required_coverage !== null && (
            <DiscoverMeter
              label={t("Required")}
              value={props.result.required_coverage * 100}
            />
          )}
          {props.result.recommended_coverage !== null && (
            <DiscoverMeter
              label={t("Recommended")}
              value={props.result.recommended_coverage * 100}
            />
          )}
        </span>
      )
    ) : (
      <span className="discover-result-meters" id={metersId}>
        <DiscoverMeter
          label={t("Similarity")}
          value={props.result.relatedness}
          title={
            props.result.uses_derived_text
              ? t("Teaching text includes derived translations")
              : undefined
          }
        />
      </span>
    );
  return (
    <CourseCard
      course={result.course}
      cardClassName={
        props.kind === "similarity"
          ? "compact-result-card result-columns"
          : "compact-result-card"
      }
      tag={
        props.kind === "next" && props.result.depends_on_inferred
          ? t("inferred")
          : undefined
      }
      renderTrigger={({ className, children, ...triggerProps }) => (
        <DiscoverRowButton
          {...triggerProps}
          cardClassName={className ?? ""}
          rowClassName={`discover-result-row${props.kind === "next" ? " next-course" : ""}${noCoverage ? " no-coverage" : ""}`}
          dataAttributes={{ "data-course-id": result.course.group_id }}
          meters={meters}
          metersId={metersId}
        >
          {children}
        </DiscoverRowButton>
      )}
    />
  );
}
