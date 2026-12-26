/** Structure course tile with shared menu and browser-owned completion. */
import { memo, useState } from "react";
import type { CourseSummary } from "../../api/types";
import { useProfileSelector } from "../../state/useProfileSelector";
import { toggleCompleted } from "../../state/course-actions";
import { useAction } from "../../shared/useAction";
import { ErrorNotice } from "../../shared/ErrorNotice";
import { useWording } from "../../shared/useWording";
import { uiText } from "../../shared/wording";
import { CourseTile } from "../../shared/course/CourseTile";

/**
 * Render one Structure course tile with its menu and completion control.
 *
 * A drag updates the pane on every pointer move. Memoizing the tile keeps every card's menu and
 * its dialogs out of those renders, and only the lifted card's own state changes.
 */
export const StructureCard = memo(function StructureCard({
  course,
  completed,
  added,
}: {
  course: CourseSummary;
  completed: boolean;
  added: boolean;
}) {
  const { store } = useProfileSelector((state) => state.selectedCourseIds);
  const [open, setOpen] = useState(false);
  const { runAction, error } = useAction();
  const { language, t } = useWording();
  return (
    <>
      <CourseTile
        course={course}
        open={open}
        onOpenChange={setOpen}
        className={`structure-card${completed ? " done" : ""}${course.is_active ? "" : " inactive"}${added ? " added" : ""}`}
        structureSurface
        actions={
          <button
            className={completed ? "is-done" : ""}
            type="button"
            aria-pressed={completed}
            aria-label={t(completed ? "Remove completion" : "Mark completed")}
            onClick={() =>
              runAction(() => {
                const text = (messageLanguage: typeof language) =>
                  uiText(
                    messageLanguage,
                    completed
                      ? "Removed completion of course {code}"
                      : "Marked course {code} as completed",
                    { code: course.code },
                  );
                store.recordStep(text, () =>
                  toggleCompleted(store, course.group_id),
                );
              })
            }
          >
            {t(completed ? "Completed (course)" : "Complete (course)")}
          </button>
        }
      />
      {error && <ErrorNotice error={error} language={language} />}
    </>
  );
});
