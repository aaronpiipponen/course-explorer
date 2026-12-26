/** Help-drawer notes naming each source part the drawing leaves out, with its location. */
import type { PrerequisiteGraphReport } from "../../../api/types";
import { localizedName } from "../../../shared/course/presentation";
import type { DisplayLanguage } from "../../../state/types";
import { reasonText, uiText } from "../../../shared/wording";

/** One ignored source part, its localized kind and where it belongs. */
export type IgnoredPartNote = {
  diagnosticId: string;
  kind: string;
  location: string;
};

/**
 * Return one note per ignored source part, in the order the report lists them.
 *
 * These are the ignored parts and the dropped substitution options. Neither draws a box, so the kind
 * and location are the whole disclosure. The location is the module the report names when it names
 * one, and otherwise the opened course.
 */
export function ignoredPartNotes(
  report: PrerequisiteGraphReport,
  language: DisplayLanguage,
): readonly IgnoredPartNote[] {
  const modules = new Map(
    report.solver.modules.map((module) => [module.group_id, module]),
  );
  const courses = new Map(
    report.solver.courses.map((course) => [course.group_id, course]),
  );
  const root = courses.get(report.solver.root_group_id);
  const rootName =
    root === undefined
      ? report.solver.root_group_id
      : localizedName(language, root.name_fi, root.name_en, root.code);
  const notes: IgnoredPartNote[] = [];
  for (const diagnostic of report.solver.diagnostics) {
    if (
      diagnostic.kind === "course_cycle" ||
      diagnostic.kind === "module_cycle"
    )
      continue;
    if (diagnostic.kind === "module_version_fallback") continue;
    const module =
      diagnostic.module_group_id === null
        ? undefined
        : modules.get(diagnostic.module_group_id);
    notes.push({
      diagnosticId: diagnostic.diagnostic_id,
      kind: reasonText(diagnostic.kind, language),
      location:
        module === undefined
          ? rootName
          : localizedName(
              language,
              module.name_fi,
              module.name_en,
              module.code ?? uiText(language, "module"),
            ),
    });
  }
  return notes;
}
