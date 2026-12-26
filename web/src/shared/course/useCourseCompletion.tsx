/** One shared course completion interaction for the course menu and the graph Complete button. */
import { useState, type ReactNode } from "react";
import type { DisplayLanguage } from "../../state/types";
import type { CourseSummary } from "../../api/types";
import { toggleCompleted } from "../../state/course-actions";
import { useProfileSelector } from "../../state/useProfileSelector";
import { ConfirmDialog } from "../ConfirmDialog";
import { ErrorNotice } from "../ErrorNotice";
import { useAction } from "../useAction";
import { useUndo } from "../useUndo";
import { useWording } from "../useWording";
import { uiText } from "../wording";
import { courseName } from "./presentation";
import { unplacedLink } from "./unplacedLinks";

/** Which completion changes one surface reports in a bottom notice. */
type CompletionNotices = "always" | "added-only";

/** Return the completion toggle, its confirmation state and its dialog for one course. */
export function useCourseCompletion(
  course: CourseSummary,
  returnFocus: () => void,
  notices: CompletionNotices = "always",
): { toggle(): void; open: boolean; dialog: ReactNode } {
  const { store, value: selected } = useProfileSelector((state) =>
    state.selectedCourseIds.includes(course.group_id),
  );
  const { value: completed } = useProfileSelector((state) =>
    state.completedCourseIds.includes(course.group_id),
  );
  const { runAction, error } = useAction();
  const { language, t } = useWording();
  const undo = useUndo();
  const [asking, setAsking] = useState(false);

  const completedText =
    (removing: boolean) => (messageLanguage: typeof language) =>
      uiText(
        messageLanguage,
        removing
          ? "Removed completion of course {code}"
          : "Marked course {code} as completed",
        { code: course.code },
      );

  const announceAdded = (text: (messageLanguage: DisplayLanguage) => string) =>
    undo.show(text, { link: unplacedLink });

  const toggle = () => {
    if (!selected) {
      setAsking(true);
      return;
    }
    const removing = completed;
    const text = completedText(removing);
    runAction(() => {
      store.recordStep(text, () => toggleCompleted(store, course.group_id));
      if (notices !== "always") return;
      undo.show(text);
    });
  };
  const confirm = () => {
    if (completed) {
      setAsking(false);
      return;
    }
    const text = (messageLanguage: DisplayLanguage) =>
      uiText(
        messageLanguage,
        "Added {code} to Unplaced studies and marked it completed",
        { code: course.code },
      );
    runAction(() => {
      store.recordStep(text, () => toggleCompleted(store, course.group_id));
      setAsking(false);
      announceAdded(text);
    });
  };
  const cancel = () => setAsking(false);

  const dialog = (
    <>
      <ConfirmDialog
        open={asking}
        title={t("Mark completed?")}
        description={t(
          "Add {name} to Unplaced studies and mark it completed?",
          { name: `${course.code} ${courseName(course, language)}` },
        )}
        confirmLabel={t("Add and complete")}
        error={error}
        onCancel={cancel}
        onConfirm={confirm}
        returnFocus={returnFocus}
      />
      {!asking && error && <ErrorNotice error={error} language={language} />}
    </>
  );

  return { toggle, open: asking, dialog };
}
