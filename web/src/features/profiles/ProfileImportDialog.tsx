/**
 * The confirmation of one imported profile, shared by the profile menu and the plan dialogs.
 *
 * The dialog reads the store and the saved profiles at confirmation time, writes one profile
 * through the overwriting or the creating operation, and calls `onClose` after a write or a cancel.
 * A dismissed or failed confirmation writes nothing, and `onImported` runs once after a write and
 * before `onClose`.
 */
import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import type { Profile } from "../../state/types";
import { useCurrentProfile } from "../../state/useCurrentProfile";
import { Dialog } from "../../shared/Dialog";
import { ErrorNotice } from "../../shared/ErrorNotice";
import { useWording } from "../../shared/useWording";
import { uiText } from "../../shared/wording";
import { ProfileNotice } from "./ProfileNotice";

function asError(caught: unknown): Error {
  return caught instanceof Error ? caught : new Error(String(caught));
}

/** Render the confirmation of one imported profile while `profile` is supplied. */
export function ProfileImportDialog({
  profile,
  onClose,
  onImported,
}: {
  profile: Profile | null;
  onClose(): void;
  onImported?(): void;
}) {
  const { store, profiles } = useCurrentProfile();
  const { language, t } = useWording();
  // The last imported profile stays in the panel while the dialog closes, and a newly supplied
  // profile replaces it in the same render.
  const [shown, setShown] = useState<Profile | null>(profile);
  if (profile !== null && shown !== profile) setShown(profile);
  const [failure, setFailure] = useState<{
    profile: Profile;
    error: Error;
  } | null>(null);
  const confirmError =
    failure !== null && failure.profile === shown ? failure.error : null;
  const name = shown === null ? "" : shown.name.trim();
  const existingProfileId =
    name === ""
      ? null
      : (Object.entries(profiles).find(
          ([, saved]) => saved.name === name,
        )?.[0] ?? null);
  const overwrite = shown !== null && existingProfileId !== null;
  const confirm = () => {
    if (shown === null) return;
    try {
      if (existingProfileId !== null)
        store.overwriteProfile(
          existingProfileId,
          shown.state,
          (messageLanguage) =>
            uiText(messageLanguage, "Import into {name}", { name }),
        );
      else store.importProfile(shown);
    } catch (caught) {
      setFailure({ profile: shown, error: asError(caught) });
      return;
    }
    setFailure(null);
    onImported?.();
    onClose();
  };
  return (
    <Dialog
      open={profile !== null}
      title={
        shown !== null
          ? t("Import profile “{name}”?", { name: shown.name })
          : ""
      }
      description={
        shown === null
          ? undefined
          : overwrite
            ? t(
                "This replaces the saved data of the profile “{name}” and makes it current.",
                { name: shown.name },
              )
            : t(
                "This creates a new profile named “{name}” and makes it current.",
                { name: shown.name },
              )
      }
      dismissLabel={t("Cancel")}
      actions={[
        {
          label: overwrite ? t("Overwrite") : t("Import"),
          value: "import",
          tone: "primary",
        },
      ]}
      onDismiss={onClose}
      onChoose={confirm}
    >
      <AnimatePresence initial={false}>
        {overwrite && (
          <ProfileNotice key="profile-existing-name">
            <ErrorNotice
              error={new Error("A profile with that name already exists")}
              language={language}
            />
          </ProfileNotice>
        )}
        {confirmError && (
          <ProfileNotice key="profile-confirm-error">
            <ErrorNotice error={confirmError} language={language} />
          </ProfileNotice>
        )}
      </AnimatePresence>
    </Dialog>
  );
}
