/**
 * The scanner page for a flashing plan transfer: it reads the frames through the camera, shows
 * the pieces it holds and confirms the profile they rebuild.
 */
import { useEffect, useRef, useState } from "react";
import { DiscoverMeter } from "../discover/DiscoverMeter";
import { ErrorNotice } from "../../shared/ErrorNotice";
import { useWording } from "../../shared/useWording";
import { PAGE_PATH } from "../../app/usePage";
import {
  addPlanFrame,
  readPlanFrame,
  type FrameCollection,
} from "../../state/planFrames";
import {
  PlanPayloadDialogs,
  type PlanPayload,
} from "../profiles/PlanPayloadDialogs";
import { useCameraScanner } from "./useCameraScanner";
import "./scan.css";

/** Render the scanner page, its one collection of pieces and the dialogs of the rebuilt payload. */
export function ScanPage({ returnToApp }: { returnToApp(): void }) {
  const { language, t } = useWording();
  const collection = useRef<FrameCollection | null>(null);
  const [progress, setProgress] = useState<{
    read: number;
    total: number;
  } | null>(null);
  const [payload, setPayload] = useState<PlanPayload | null>(null);
  const originalTitle = useRef(document.title);

  useEffect(() => {
    document.title = t("Scan code");
  }, [t]);
  useEffect(
    () => () => {
      document.title = originalTitle.current;
    },
    [],
  );

  /** Hold one decoded frame, and open the confirmation once its series is complete. */
  const readPiece = (text: string) => {
    const frame = readPlanFrame(text);
    if (frame === null) return;
    const next = addPlanFrame(collection.current, frame);
    collection.current = next.collection;
    const read = next.collection.pieces.size;
    const total = next.collection.total;
    setProgress((previous) =>
      previous !== null && previous.read === read && previous.total === total
        ? previous
        : { read, total },
    );
    if (next.payload !== null) setPayload({ text: next.payload });
  };

  const { videoRef, error } = useCameraScanner({
    active: payload === null,
    onText: readPiece,
  });

  const restart = () => {
    collection.current = null;
    setProgress(null);
    setPayload(null);
  };

  return (
    <div className="scan-page thin-scrollbar">
      <main className="scan-shell">
        <a
          className="scan-return"
          href={PAGE_PATH.app}
          onClick={(event) => {
            event.preventDefault();
            returnToApp();
          }}
        >
          {t("Return to app")}
        </a>
        <h1>{t("Scan code")}</h1>
        <p className="scan-hint">
          {t(
            "Point the camera at the code on the other device. The pieces can be read in any order.",
          )}
        </p>
        <div className="scan-viewport">
          <video className="scan-video" ref={videoRef} muted playsInline />
        </div>
        <div className="scan-status">
          {error !== null ? (
            <ErrorNotice error={error} language={language} />
          ) : (
            progress !== null && (
              <DiscoverMeter
                label={t("{read} of {total}", {
                  read: progress.read,
                  total: progress.total,
                })}
                value={(progress.read / progress.total) * 100}
              />
            )
          )}
        </div>
      </main>
      <PlanPayloadDialogs
        payload={payload}
        onClose={restart}
        onImported={returnToApp}
      />
    </div>
  );
}
