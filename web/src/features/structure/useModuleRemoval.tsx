/**
 * Module removal for the structure surfaces: removes at once when nothing is at stake and
 * otherwise asks through the shared removal confirmation.
 */
import { useRef, useState, type ReactElement } from "react";
import type { ModuleSummary } from "../../api/types";
import { useWording } from "../../shared/useWording";
import type { indexResolved, StructureNode } from "./model";
import { ModuleRemoveDialog } from "./ModuleRemoveDialog";
import { moduleName, nodeWordingKind } from "./presentation";

/**
 * Return the removal decision of one module, the confirmation it opens and its dismissal.
 *
 * A module whose current contents differ from the contents its own place draws for it with its own
 * official defaults, or that holds completed courses, asks first, so the choice that also removes
 * completions is one click. Any other module goes at once. The module is resolved from the
 * displayed structure, so its node is present in `index`.
 */
export function useModuleRemoval(
  editor: {
    hasNodeEdits(node: StructureNode): boolean;
    deselectRuleModule(
      module: ModuleSummary,
      removedCourseIds?: readonly string[],
    ): boolean;
  },
  index: ReturnType<typeof indexResolved>,
  completedCourseIds: readonly string[],
): {
  /** `focusTarget` receives focus when the confirmation closes, and defaults to the focused element. */
  remove(module: ModuleSummary, focusTarget?: HTMLElement | null): void;
  cancel(): void;
  dialog: ReactElement;
} {
  const { language } = useWording();
  const [pending, setPending] = useState<{
    module: ModuleSummary;
    /** Whether the module holds changes to its official content. */
    hasEdits: boolean;
  } | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const completed = new Set(completedCourseIds);
  /** The completed courses one module renders, for its removal outcome. */
  const completedInside = (module: ModuleSummary) =>
    (index.moduleAt.get(module.group_id)?.subtree ?? [])
      .map((course) => course.group_id)
      .filter((id) => completed.has(id));
  const remove = (
    module: ModuleSummary,
    focusTarget: HTMLElement | null = document.activeElement instanceof
    HTMLElement
      ? document.activeElement
      : null,
  ) => {
    const held = index.moduleAt.get(module.group_id)!;
    const hasEdits = editor.hasNodeEdits(held.node);
    if (!hasEdits && completedInside(module).length === 0) {
      editor.deselectRuleModule(module);
      return;
    }
    opener.current = focusTarget;
    setPending({ module, hasEdits });
  };
  const dialog = (
    <ModuleRemoveDialog
      open={pending !== null}
      operation="remove"
      holderKind={
        pending
          ? nodeWordingKind({ kind: "module", module: pending.module })
          : "module"
      }
      name={pending ? moduleName(pending.module, language) : ""}
      hasEdits={pending?.hasEdits ?? false}
      hasCompletedCourses={
        pending !== null && completedInside(pending.module).length > 0
      }
      onCancel={() => setPending(null)}
      onKeep={() => {
        if (pending) editor.deselectRuleModule(pending.module);
        setPending(null);
      }}
      onRemove={() => {
        if (pending)
          editor.deselectRuleModule(
            pending.module,
            completedInside(pending.module),
          );
        setPending(null);
      }}
      returnFocus={() => opener.current?.focus({ preventScroll: true })}
    />
  );
  return { remove, cancel: () => setPending(null), dialog };
}
