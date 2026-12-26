/** Canonical basis chips, the custom editor and the optionally expanded official course list. */
import { memo, useRef } from "react";
import { PickerOverlay } from "../../shared/PickerOverlay";
import { ErrorNotice } from "../../shared/ErrorNotice";
import { CourseListRow } from "../../shared/course/CourseListRow";
import { useCourseSummaries } from "../../shared/course/useCourseSummaries";
import { creditsText, courseName } from "../../shared/course/presentation";
import {
  coursesUseAssumedCredits,
  effectiveCourseCredits,
} from "../../solver/credits";
import { useWebFeatures } from "../../app/useWebFeatures";
import { useScrollableList } from "../../shared/useScrollableList";
import { useWording } from "../../shared/useWording";
import type { DiscoveryBasis } from "./state";
import { CustomBasisEditor } from "./CustomBasisEditor";
import {
  DiscoverBasisSwitch,
  discoveryBasisLabel,
} from "./DiscoverBasisSwitch";

/** Render the chosen discovery basis, its expandable details and the custom editor. */
export const DiscoverBasis = memo(function DiscoverBasis({
  basis,
  courseIds,
  phone,
  expanded,
  onExpandedChange,
  onBasisChange,
  onAdd,
  onRemove,
}: {
  basis: DiscoveryBasis;
  courseIds: readonly string[];
  phone: boolean;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  onBasisChange: (basis: DiscoveryBasis) => void;
  onAdd: (groupId: string) => void;
  onRemove: (groupId: string) => void;
}) {
  const { courses, loading, error } = useCourseSummaries(courseIds);
  const { language, t } = useWording();
  const { assumed_course_credits } = useWebFeatures();
  const list = useRef<HTMLDivElement>(null);
  // The scrollbar sits inside the right padding, so the rows keep the same gap on both sides.
  useScrollableList(list, [courses.length, loading, expanded]);
  const basisLabel = t(discoveryBasisLabel(basis));
  const totalCredits = courses.reduce(
    (total, course) =>
      total +
      Number(effectiveCourseCredits(course, assumed_course_credits)) / 100,
    0,
  );
  const assumedCreditsUsed = coursesUseAssumedCredits(courses);
  const custom = basis === "custom";
  const editBasis = (
    <button
      type="button"
      className="discover-chip more"
      aria-expanded={expanded}
      onClick={() => onExpandedChange(true)}
    >
      {t("Edit basis")}
    </button>
  );

  const countLabel = courseIds.length
    ? `${courseIds.length} ${t(courseIds.length === 1 ? "course" : "courses")}`
    : t("no courses");

  return (
    <section
      className="discover-basis"
      aria-label={t("Basis: {basis}", { basis: basisLabel })}
    >
      <div className="discover-basis-summary">
        <div className="discover-basis-meta">
          <span className="eyebrow">{t("Based on")}</span>
          {phone ? (
            <span className="eyebrow discover-basis-type">{basisLabel}</span>
          ) : (
            <DiscoverBasisSwitch basis={basis} onChange={onBasisChange} />
          )}
          <span className="eyebrow">·&nbsp;&nbsp;{countLabel}</span>
        </div>
        {courseIds.length ? (
          <>
            {courses.slice(0, 4).map((course) => (
              <span className="discover-chip" key={course.group_id}>
                <b>{course.code}</b> {courseName(course, language)}
              </span>
            ))}
            {custom
              ? editBasis
              : courseIds.length > 4 && (
                  <button
                    type="button"
                    className="discover-chip more"
                    aria-expanded={expanded}
                    onClick={() => onExpandedChange(!expanded)}
                  >
                    {t("+{count} more", { count: courseIds.length - 4 })}
                  </button>
                )}
          </>
        ) : (
          custom && editBasis
        )}
      </div>
      {!custom && error && <ErrorNotice error={error} language={language} />}
      {!custom && !error && loading && (
        <p className="discover-basis-status">{t("Loading course details…")}</p>
      )}
      <PickerOverlay
        open={expanded}
        onClose={() => onExpandedChange(false)}
        eyebrow={`// ${t("Basis · {basis}", { basis: basisLabel })}`}
        cardClassName="expanded-list-picker"
      >
        <p className="discover-total">
          {t(
            courseIds.length === 1
              ? "{total} cr total · {count} course"
              : "{total} cr total · {count} courses",
            { total: totalCredits, count: courseIds.length },
          )}
          {assumedCreditsUsed && (
            <span className="assumed-note"> · {t("Assumed credits used")}</span>
          )}
        </p>
        {custom ? (
          <CustomBasisEditor
            open={expanded}
            courseIds={courseIds}
            courses={courses}
            loading={loading}
            error={error}
            onAdd={onAdd}
            onRemove={onRemove}
          />
        ) : (
          <div className="discover-basis-list thin-scrollbar" ref={list}>
            {courses.map((course) => (
              <CourseListRow
                course={course}
                trailing={creditsText(course, language)}
                reveal
                key={course.group_id}
              />
            ))}
          </div>
        )}
      </PickerOverlay>
    </section>
  );
});
