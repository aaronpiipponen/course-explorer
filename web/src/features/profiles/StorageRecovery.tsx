/**
 * Standalone screen for unreadable saved browser data.
 *
 * No profile language exists here, so the screen states its failure and its controls in English.
 * Export hands the stored text out unchanged, and reset asks for a confirmation before it
 * replaces every profile.
 */
import { useState } from "react";
import { Dialog } from "../../shared/Dialog";
import { ErrorNotice } from "../../shared/ErrorNotice";
import { useAction } from "../../shared/useAction";

/** Render the recovery screen for unreadable saved browser data. */
export function StorageRecovery({
  error,
  onExport,
  onReset,
}: {
  error: Error;
  onExport(): void | Promise<void>;
  onReset(): void;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { runAction, error: exportError } = useAction();
  const { runAction: runReset, error: resetError } = useAction();
  return (
    <main className="storage-recovery">
      <section className="recovery-panel">
        <ErrorNotice error={error} language="en" />
        {exportError && <ErrorNotice error={exportError} language="en" />}
        <div className="recovery-actions">
          <button
            className="dialog-cancel"
            type="button"
            onClick={() => runAction(onExport)}
          >
            Export saved data
          </button>
          <button
            className="dialog-confirm"
            type="button"
            onClick={() => setConfirmOpen(true)}
          >
            Reset saved data
          </button>
        </div>
      </section>
      <Dialog
        open={confirmOpen}
        title="Reset saved data"
        description="This deletes every profile saved in this browser. The app then starts with a new My plan profile."
        dismissLabel="Cancel"
        actions={[{ label: "Reset", value: "reset", tone: "primary" }]}
        onDismiss={() => setConfirmOpen(false)}
        onChoose={() => runReset(onReset)}
      >
        {resetError && <ErrorNotice error={resetError} language="en" />}
      </Dialog>
    </main>
  );
}
