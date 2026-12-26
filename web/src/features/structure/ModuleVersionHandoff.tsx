/** Modal prompt that chooses one exact version of a module group with several candidates. */
import { useState } from "react";
import type { RefObject } from "react";
import type { CatalogueModule, ModuleLookupGroup } from "../../api/types";
import { Dialog } from "../../shared/Dialog";
import { useWording } from "../../shared/useWording";
import { ModuleVersionLabel } from "./ModuleVersionLabel";
import { moduleName } from "./presentation";

/**
 * Render one ambiguous group's version prompt.
 *
 * The dialog keeps its options mounted while it animates closed. Choosing a version reports the
 * exact canonical identity, and Cancel leaves the lookup and its query untouched.
 */
export function ModuleVersionHandoff({
  group,
  cancelRef,
  disabled,
  onCancel,
  onSelect,
  returnFocus = () => undefined,
}: {
  group: ModuleLookupGroup | null;
  cancelRef: RefObject<HTMLButtonElement | null>;
  disabled: boolean;
  onCancel(): void;
  onSelect(module: CatalogueModule): void;
  /** Runs when the prompt closes. A lookup surface omits it, because its hook focuses the query. */
  returnFocus?(): void;
}) {
  const { language, t } = useWording();
  // The close animation keeps showing the group the prompt opened with.
  const [retained, setRetained] = useState<ModuleLookupGroup | null>(null);
  if (group && group !== retained) setRetained(group);
  const shown = group ?? retained;
  return (
    <Dialog
      open={group !== null}
      size="wide"
      eyebrow={t("module versions")}
      title={t("Choose module version")}
      description={
        shown
          ? t(
              "{name} has more than one version in the curriculum. Choose the version to add.",
              { name: moduleName(shown, language) },
            )
          : undefined
      }
      dismissLabel={t("Cancel")}
      dismissRef={cancelRef}
      busy={disabled}
      onDismiss={onCancel}
      returnFocus={returnFocus}
    >
      <div className="module-versions thin-scrollbar">
        {shown?.candidates.map((candidate) => {
          const target = { group_id: shown.group_id, ...candidate };
          return (
            <button
              key={candidate.source_version_id}
              type="button"
              className="dialog-option module-version-option"
              disabled={disabled}
              aria-label={t("Add {code} {name} to the structure", {
                code: candidate.code ?? "",
                name: moduleName(target, language),
              })}
              onClick={() => onSelect(target)}
            >
              <span className="dialog-code">{candidate.code ?? ""}</span>
              <span className="dialog-name">
                {moduleName(target, language)}
              </span>
              <span className="module-version-add">{t("+ add")}</span>
              <ModuleVersionLabel version={candidate} />
            </button>
          );
        })}
      </div>
    </Dialog>
  );
}
