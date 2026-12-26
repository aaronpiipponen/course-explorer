/**
 * One choice for a completed course that is deselected from Structure.
 *
 * A course that already sits under Unplaced studies is only removed, because keeping it loose there
 * changes nothing. Any other completed course offers keeping it under Unplaced studies or removing
 * it from the selection together with its completion.
 */
import { Dialog, type DialogAction } from "../../shared/Dialog";
import { useWording } from "../../shared/useWording";

/** Render one choice for a completed course deselected from Structure. */
export function CompletedCourseDeselectDialog({
  open,
  courseCode,
  unplaced,
  onCancel,
  onKeepLoose,
  onRemove,
  returnFocus,
}: {
  open: boolean;
  courseCode: string;
  /** Whether the course already sits under Unplaced studies, where keeping it loose changes nothing. */
  unplaced: boolean;
  onCancel(): void;
  onKeepLoose(): void;
  onRemove(): void;
  returnFocus(): void;
}) {
  const { t } = useWording();
  const actions: DialogAction<"keep" | "remove">[] = [
    ...(unplaced ? [] : [{ label: t("Move"), value: "keep" as const }]),
    { label: t("Remove"), value: "remove", tone: "primary" },
  ];
  return (
    <Dialog
      open={open}
      title={t("Completed course")}
      description={
        unplaced
          ? t(
              "This removes {code} from your selection together with its completion.",
              { code: courseCode },
            )
          : t(
              "This moves {code} to Unplaced studies and keeps its completion, or removes it from your selection together with its completion.",
              { code: courseCode },
            )
      }
      dismissLabel={t("Cancel")}
      actions={actions}
      onDismiss={onCancel}
      onChoose={(value) => (value === "keep" ? onKeepLoose() : onRemove())}
      returnFocus={returnFocus}
    />
  );
}
