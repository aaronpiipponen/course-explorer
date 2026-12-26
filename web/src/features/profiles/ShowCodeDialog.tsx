/** The dialog that shows the open profile as a loop of plan frames. */
import { useState } from "react";
import { Dialog } from "../../shared/Dialog";
import { useWording } from "../../shared/useWording";
import { PlanCodeView } from "./PlanCodeView";

/** Show one prepared payload as a repeating loop of codes while `payload` is supplied. */
export function ShowCodeDialog({
  payload,
  onClose,
}: {
  payload: string | null;
  onClose(): void;
}) {
  const { t } = useWording();
  // The last payload stays in the panel while the dialog closes and its code keeps drawing.
  const [shown, setShown] = useState<string | null>(payload);
  if (payload !== null && shown !== payload) setShown(payload);
  return (
    <Dialog
      open={payload !== null}
      title={t("Show code")}
      description={t(
        "On the other device, choose Scan code in the profile menu and point its camera at this code. The code repeats until every piece is read. It holds your whole plan, and anyone who can see it can read it.",
      )}
      dismissLabel={t("Close")}
      onDismiss={onClose}
    >
      {shown !== null && <PlanCodeView payload={shown} />}
    </Dialog>
  );
}
