/** Compact confirmation with Cancel and one confirming action, rendered through `Dialog`. */
import { Dialog } from "./Dialog";
import { ErrorNotice } from "./ErrorNotice";
import { useWording } from "./useWording";

/** Render one confirmation dialog with a cancel action and one confirming action. */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  error,
  onCancel,
  onConfirm,
  returnFocus,
}: {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel: string;
  error?: Error | null;
  onCancel(): void;
  onConfirm(): void;
  returnFocus?(): void;
}) {
  const { language, t } = useWording();
  return (
    <Dialog
      open={open}
      title={title}
      description={description}
      dismissLabel={t("Cancel")}
      actions={[{ label: confirmLabel, value: "confirm", tone: "primary" }]}
      onDismiss={onCancel}
      onChoose={onConfirm}
      returnFocus={returnFocus}
    >
      {error && <ErrorNotice error={error} language={language} />}
    </Dialog>
  );
}
