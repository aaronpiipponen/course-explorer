/** Accessible replacement choice for a full comparison, hydrated from official summaries. */
import type { CourseSummary } from "../../api/types";
import { replaceComparisonSlot } from "./actions";
import { useProfileSelector } from "../../state/useProfileSelector";
import { courseName } from "../../shared/course/presentation";
import { useCourseSummaries } from "../../shared/course/useCourseSummaries";
import { Dialog } from "../../shared/Dialog";
import { ErrorNotice } from "../../shared/ErrorNotice";
import { useAction } from "../../shared/useAction";
import { useWording } from "../../shared/useWording";

/** Render the dialog that chooses which comparison slot to replace. */
export function ComparisonReplaceDialog({
  course,
  open,
  onClose,
  onReplaced,
  returnFocus,
}: {
  course: CourseSummary;
  open: boolean;
  onClose: () => void;
  /** Report that a chosen slot takes this course. */
  onReplaced: () => void;
  returnFocus: () => void;
}) {
  const { store, value: slots } = useProfileSelector(
    (state) => state.compare.slots,
  );
  const { language, t } = useWording();
  const slotA = open ? slots[0] : null;
  const slotB = open ? slots[1] : null;
  const summaryA = useCourseSummaries(slotA ? [slotA] : []);
  const summaryB = useCourseSummaries(slotB ? [slotB] : []);
  const loading = summaryA.loading || summaryB.loading;
  const requestError = summaryA.error ?? summaryB.error;
  const { runAction, error: actionError } = useAction();
  const choose = (slot: 0 | 1) =>
    runAction(() => {
      replaceComparisonSlot(store, course.group_id, slot);
      onClose();
      onReplaced();
    });
  return (
    <Dialog
      open={open}
      size="wide"
      eyebrow={t("compare is full")}
      title={t("Replace which course?")}
      description={t(
        "Two courses are already in the comparison. Choose the one to replace with {name}.",
        {
          name: `${course.code} ${courseName(course, language)}`,
        },
      )}
      dismissLabel={t("Cancel")}
      onDismiss={onClose}
      returnFocus={returnFocus}
    >
      {loading && <p>{t("Loading comparison courses…")}</p>}
      {requestError && <ErrorNotice error={requestError} language={language} />}
      {actionError && <ErrorNotice error={actionError} language={language} />}
      {!loading &&
        !requestError &&
        slots.map((id, index) => {
          const summary = index === 0 ? summaryA : summaryB;
          const found = summary.courses.find((item) => item.group_id === id);
          const letter = index === 0 ? "A" : "B";
          return (
            <button
              key={index}
              type="button"
              className="dialog-option"
              aria-label={t("Replace slot {slot}: {name}", {
                slot: letter,
                name: found
                  ? `${found.code} ${courseName(found, language)}`
                  : t("course details unavailable"),
              })}
              onClick={() => choose(index as 0 | 1)}
            >
              <span className="dialog-code">{found?.code}</span>
              <span className="dialog-name">
                {found
                  ? courseName(found, language)
                  : t("Course details unavailable")}
              </span>
              <span className="dialog-label">{t("Replace")}</span>
            </button>
          );
        })}
    </Dialog>
  );
}
