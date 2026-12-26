/** The module type choice as one switch over the supplied types and Any, shared by both lists. */
import type { ModuleType } from "../../api/types";
import { OptionSwitch } from "../OptionSwitch";
import { useWording } from "../useWording";
import {
  MODULE_TYPE_CHOICE_LABELS,
  MODULE_TYPE_CHOICE_ORDER,
} from "./typeLabels";

/**
 * Render the Type choice over `types` and Any.
 *
 * Any comes last by default and first with `anyFirst`. Options follow
 * `MODULE_TYPE_CHOICE_ORDER` regardless of the caller's order. A caller whose list may lack the
 * chosen type supplies it, so the selected option always exists. `showLabel` draws the visible
 * caption and `phone` uses the phone wording for Any. Discover's desktop row places the bare
 * switch beside its unlabeled neighbors.
 */
export function ModuleTypeSwitch({
  types,
  value,
  onChange,
  anyFirst = false,
  showLabel = true,
  phone = false,
}: {
  types: readonly ModuleType[];
  value: ModuleType | null;
  onChange: (type: ModuleType | null) => void;
  /** Put Any first instead of last. The Search filter uses this order. */
  anyFirst?: boolean;
  /** Draw the visible Type caption. The bare desktop switch turns it off. */
  showLabel?: boolean;
  /** Use the phone wording for Any. */
  phone?: boolean;
}) {
  const { t } = useWording();
  const ordered = [...types].sort(
    (left, right) =>
      MODULE_TYPE_CHOICE_ORDER.indexOf(left) -
      MODULE_TYPE_CHOICE_ORDER.indexOf(right),
  );
  const choices: (ModuleType | null)[] = anyFirst
    ? [null, ...ordered]
    : [...ordered, null];
  const toggle = (
    <OptionSwitch
      labels={choices.map((type) =>
        type === null
          ? t(phone ? "Any (phone)" : "Any")
          : t(MODULE_TYPE_CHOICE_LABELS[type]),
      )}
      selectedIndex={choices.indexOf(value)}
      onChange={(index) => onChange(choices[index])}
      ariaLabel={t("Type")}
    />
  );
  if (!showLabel) return toggle;
  return (
    <div className="filter-select">
      <span className="filter-select-label">{t("Type")}</span>
      {toggle}
    </div>
  );
}
