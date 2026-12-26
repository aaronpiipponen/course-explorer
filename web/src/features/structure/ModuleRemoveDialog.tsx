/**
 * One compact confirmation for removing or resetting a programme or a module.
 *
 * The `operation` prop selects the removal or the reset presentation, and `holderKind` selects the
 * programme or module nouns of the title and of the description. Every state shows one short
 * description of the ordinary action: a removal names the holder that leaves the structure, and a
 * reset names the holder whose official content is restored. A scope that holds a completed course
 * shows the further choice between keeping those completions and clearing or removing them, and
 * only then does the panel offer `Delete all` or `Reset all`. A removal outcome is the caller's:
 * the ordinary choice keeps completed courses loose in Unplaced studies, and the destructive
 * `Delete all` drops their selection and completion with the removed holder. The destructive
 * `Reset all` clears the completions its scope holds.
 */
import { useState } from "react";
import { Dialog, type DialogAction } from "../../shared/Dialog";
import { ErrorNotice } from "../../shared/ErrorNotice";
import { useWording } from "../../shared/useWording";
import type { UiTextKey } from "../../shared/wording";

/** The variant one open confirmation shows, kept while the panel animates closed. */
type Target = {
  name: string;
  hasEdits: boolean;
  hasCompletedCourses: boolean;
  operation: "remove" | "reset";
  holderKind: "programme" | "module";
};

/** One description per operation, holder noun and completion presence. */
const DESCRIPTIONS: {
  remove: Record<
    "programme" | "module",
    {
      withoutCompletions: UiTextKey;
      withCompletions: UiTextKey;
      edits: UiTextKey;
      editsWithCompletions: UiTextKey;
    }
  >;
  reset: Record<
    "programme" | "module",
    {
      withoutCompletions: UiTextKey;
      withCompletions: UiTextKey;
    }
  >;
} = {
  remove: {
    programme: {
      withoutCompletions: "This removes this programme from the structure.",
      withCompletions:
        "This programme holds completed courses. Keep them under Unplaced studies, or remove them with their completions.",
      edits:
        "This programme has changes to its official content. Removing it discards them.",
      editsWithCompletions:
        "This programme has changes to its official content. Removing it discards them. Keep completed courses under Unplaced studies, or remove them with their completions.",
    },
    module: {
      withoutCompletions: "This removes this module from the structure.",
      withCompletions:
        "This module holds completed courses. Keep them under Unplaced studies, or remove them with their completions.",
      edits:
        "This module has changes to its official content. Removing it discards them.",
      editsWithCompletions:
        "This module has changes to its official content. Removing it discards them. Keep completed courses under Unplaced studies, or remove them with their completions.",
    },
  },
  reset: {
    programme: {
      withoutCompletions: "This restores this programme's official content.",
      withCompletions:
        "This restores this programme's official content. Keep completed courses, or clear their completions too.",
    },
    module: {
      withoutCompletions: "This restores this module's official content.",
      withCompletions:
        "This restores this module's official content. Keep completed courses, or clear their completions too.",
    },
  },
};

/** Render one confirmation for removing or resetting a programme or module. */
export function ModuleRemoveDialog({
  open,
  name,
  hasEdits,
  hasCompletedCourses,
  operation,
  holderKind,
  busy = false,
  error = null,
  onCancel,
  onKeep,
  onRemove,
  returnFocus,
}: {
  open: boolean;
  name: string;
  /** Whether the target's current contents differ from its official content. */
  hasEdits: boolean;
  /** Whether the removal or reset target holds completed courses. */
  hasCompletedCourses: boolean;
  /** `reset` shares this compact panel with the removal confirmation. */
  operation: "remove" | "reset";
  /** The nouns the title and the description use. */
  holderKind: "programme" | "module";
  busy?: boolean;
  error?: Error | null;
  onCancel(): void;
  /** The ordinary removal, or the ordinary reset that keeps completed courses. */
  onKeep(): void;
  /** The destructive removal, or `Reset all`, which drops the affected completions too. */
  onRemove(): void;
  returnFocus(): void;
}) {
  const { language, t } = useWording();
  // The close animation keeps showing the content the confirmation opened with.
  const [retained, setRetained] = useState<Target | null>(null);
  const current: Target | null = open
    ? { name, hasEdits, hasCompletedCourses, operation, holderKind }
    : null;
  if (
    current &&
    (retained?.name !== current.name ||
      retained.hasEdits !== current.hasEdits ||
      retained.hasCompletedCourses !== current.hasCompletedCourses ||
      retained.operation !== current.operation ||
      retained.holderKind !== current.holderKind)
  )
    setRetained(current);
  const shown = current ?? retained;
  const reset = shown?.operation === "reset";
  const description: UiTextKey | null = shown
    ? shown.operation === "remove" && shown.hasEdits
      ? DESCRIPTIONS.remove[shown.holderKind][
          shown.hasCompletedCourses ? "editsWithCompletions" : "edits"
        ]
      : DESCRIPTIONS[shown.operation][shown.holderKind][
          shown.hasCompletedCourses ? "withCompletions" : "withoutCompletions"
        ]
    : null;
  const title = reset
    ? shown?.holderKind === "programme"
      ? t("Reset programme “{name}”?", { name: shown?.name ?? name })
      : t("Reset module “{name}”?", { name: shown?.name ?? name })
    : shown?.holderKind === "programme"
      ? t("Delete programme “{name}”?", { name: shown?.name ?? name })
      : t("Delete module “{name}”?", { name: shown?.name ?? name });
  const actions: DialogAction<"keep" | "remove">[] = [
    { label: reset ? t("Reset") : t("Delete"), value: "keep" },
    ...(shown?.hasCompletedCourses
      ? [
          {
            label: reset ? t("Reset all") : t("Delete all"),
            value: "remove" as const,
            tone: "primary" as const,
          },
        ]
      : []),
  ];
  return (
    <Dialog
      open={open}
      title={title}
      description={description ? t(description) : undefined}
      dismissLabel={t("Cancel")}
      busy={busy}
      actions={actions}
      onDismiss={onCancel}
      onChoose={(value) => (value === "keep" ? onKeep() : onRemove())}
      returnFocus={returnFocus}
    >
      {error && <ErrorNotice error={error} language={language} />}
    </Dialog>
  );
}
