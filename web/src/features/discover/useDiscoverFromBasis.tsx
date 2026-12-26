/**
 * The open-Discover action of the course and module menus, which asks first when the custom basis
 * was edited by hand.
 */
import { useState, type ReactElement } from "react";
import { ConfirmDialog } from "../../shared/ConfirmDialog";
import { useAction } from "../../shared/useAction";
import { useUndo } from "../../shared/useUndo";
import { useWording } from "../../shared/useWording";
import { useCurrentProfile } from "../../state/useCurrentProfile";
import { useProfileSelector } from "../../state/useProfileSelector";
import { openDiscoverFromBasis } from "./actions";

/** One custom basis a Discover action opens, as `openDiscoverFromBasis` takes it. */
type DiscoverBasis = Parameters<typeof openDiscoverFromBasis>[2];

/**
 * Return the open-Discover action and the confirmation it may show.
 *
 * `open` replaces the custom list at once when the user has not edited that list by hand. Otherwise
 * it waits for the confirmation, and canceling leaves the profile and the tab as they were. The
 * caller renders `dialog` once.
 */
export function useDiscoverFromBasis(returnFocus: () => void): {
  open(basis: DiscoverBasis): void;
  dialog: ReactElement;
} {
  const { store } = useCurrentProfile();
  const undo = useUndo();
  const { value: customEdited } = useProfileSelector(
    (state) => state.discover.customEdited,
  );
  const { t } = useWording();
  const { runAction, error } = useAction();
  const [pending, setPending] = useState<DiscoverBasis | null>(null);
  const open = (basis: DiscoverBasis) => {
    if (customEdited) setPending(basis);
    else openDiscoverFromBasis(store, undo.show, basis);
  };
  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      title={t("Replace your custom basis?")}
      description={t(
        "Similar courses, Similar modules and What this opens replace the custom list you edited by hand.",
      )}
      confirmLabel={t("Replace")}
      error={error}
      onCancel={() => setPending(null)}
      onConfirm={() =>
        runAction(() => {
          if (pending) openDiscoverFromBasis(store, undo.show, pending);
          setPending(null);
        })
      }
      returnFocus={returnFocus}
    />
  );
  return { open, dialog };
}
