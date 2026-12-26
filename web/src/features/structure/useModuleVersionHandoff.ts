/**
 * One module-version hand-off for a lookup surface: the selected several-policy-version group, its
 * Cancel control, direct activation of a group's one policy version and explicit pick.
 *
 * The hand-off writes nothing until a candidate is selected. A changed reset key clears the
 * selection, and Cancel returns focus to the surface's own query input. Every pick, direct or
 * explicit, returns focus there before it hands the module over, except at phone width where a
 * query focus would raise the on-screen keyboard.
 */
import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { CatalogueModule, ModuleLookupGroup } from "../../api/types";
import { useMediaQuery } from "../../shared/useMediaQuery";
import { PHONE_SHELL_QUERY } from "../../shared/viewport";

/** Return the hand-off state and operations one lookup surface renders. */
export function useModuleVersionHandoff(
  onPick: (module: CatalogueModule) => void,
  inputRef: RefObject<HTMLInputElement | null> | null,
  resetKey: string,
): {
  group: ModuleLookupGroup | null;
  cancelRef: RefObject<HTMLButtonElement | null>;
  activate(target: ModuleLookupGroup): void;
  pick(module: CatalogueModule): void;
  cancel(): void;
} {
  const [group, setGroup] = useState<ModuleLookupGroup | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const phone = useMediaQuery(PHONE_SHELL_QUERY);
  useEffect(() => {
    setGroup(null);
  }, [resetKey]);
  useEffect(() => {
    // The activated row leaves the results, so focus moves to the hand-off's first control.
    if (group) cancelRef.current?.focus({ preventScroll: true });
  }, [group]);
  const pick = (module: CatalogueModule) => {
    setGroup(null);
    if (phone) {
      onPick(module);
      return;
    }
    requestAnimationFrame(() => {
      inputRef?.current?.focus({ preventScroll: true });
      onPick(module);
    });
  };
  /**
   * Pick the policy's one version at once, or hand a group the policy leaves to several versions
   * to the picker.
   *
   * A group with one candidate is picked at once, which is also how a caller hands over the one
   * version the profile holds. A group with several candidates is added at once when exactly one
   * carries the policy mark. The search row never chooses a version itself.
   */
  const activate = (target: ModuleLookupGroup) => {
    if (target.candidates.length === 1) {
      pick({ group_id: target.group_id, ...target.candidates[0] });
      return;
    }
    const policy = target.candidates.filter(
      (candidate) => candidate.selected_by_policy,
    );
    if (policy.length === 1) {
      pick({ group_id: target.group_id, ...policy[0] });
      return;
    }
    setGroup(target);
  };
  const cancel = () => {
    setGroup(null);
    // The prompt leaves the document in this update, so focus returns after its removal.
    requestAnimationFrame(() =>
      inputRef?.current?.focus({ preventScroll: true }),
    );
  };
  return { group, cancelRef, activate, pick, cancel };
}
