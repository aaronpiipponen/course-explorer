/**
 * The confirmation or the refusal of one plan payload, shared by the address reader and the
 * scanner page.
 *
 * A payload is decoded against the cached catalogue and waits in the shared import confirmation.
 * The confirmation's write is the only write this component makes, so nothing reaches the store
 * before the user confirms.
 */
import { useEffect, useState } from "react";
import type { Profile } from "../../state/types";
import { readCachedCatalogue } from "../../shared/course/catalogue";
import { decodePlanLink } from "../../state/planLink";
import { useReadCache } from "../../app/useReadCache";
import { Dialog } from "../../shared/Dialog";
import { ErrorNotice } from "../../shared/ErrorNotice";
import { useWording } from "../../shared/useWording";
import { ProfileImportDialog } from "./ProfileImportDialog";

/** One encoded plan payload waiting for the confirmation of the profile it carries. */
export type PlanPayload = { text: string };

function asError(caught: unknown): Error {
  return caught instanceof Error ? caught : new Error(String(caught));
}

/** Decode one payload against the served catalogue and confirm the profile it carries. */
export function PlanPayloadDialogs({
  payload,
  onClose,
  onImported,
}: {
  payload: PlanPayload | null;
  onClose(): void;
  onImported?(): void;
}) {
  const cache = useReadCache();
  const { language, t } = useWording();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<Error | null>(null);
  // The last error stays in the dialog while it closes, because the effect clears `error` as soon as
  // the payload is gone.
  const [shownError, setShownError] = useState<Error | null>(null);
  if (error !== null && shownError !== error) setShownError(error);
  useEffect(() => {
    let current = true;
    setProfile(null);
    setError(null);
    if (payload === null) return;
    void readCachedCatalogue(cache).then(
      (catalogue) =>
        decodePlanLink(payload.text, catalogue).then(
          (decoded) => {
            if (current) setProfile(decoded);
          },
          (caught) => {
            if (current) setError(asError(caught));
          },
        ),
      (caught) => {
        if (current) setError(asError(caught));
      },
    );
    return () => {
      current = false;
    };
  }, [cache, payload]);
  return (
    <>
      <ProfileImportDialog
        profile={payload === null ? null : profile}
        onClose={onClose}
        onImported={onImported}
      />
      <Dialog
        open={error !== null && payload !== null}
        title={t("The plan link could not be opened")}
        dismissLabel={t("Close")}
        onDismiss={onClose}
      >
        {shownError !== null && (
          <ErrorNotice error={shownError} language={language} />
        )}
      </Dialog>
    </>
  );
}
