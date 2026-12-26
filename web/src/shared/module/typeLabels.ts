/** The Type-switch order and short labels. */
import type { ModuleType } from "../../api/types";
import type { UiTextKey } from "../wording";

/** The Type switch order: study modules first, then programmes and grouping modules. */
export const MODULE_TYPE_CHOICE_ORDER: readonly ModuleType[] = [
  "StudyModule",
  "DegreeProgramme",
  "GroupingModule",
];

/** Short type names for the Type switches, where the Type label supplies the context. */
export const MODULE_TYPE_CHOICE_LABELS: Record<ModuleType, UiTextKey> = {
  StudyModule: "Module",
  DegreeProgramme: "Programme",
  GroupingModule: "Grouping",
};
