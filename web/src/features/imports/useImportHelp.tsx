/** The import, configured-format and configured-script help sections that Structure and the profile panel share. */
import { useWebFeatures } from "../../app/useWebFeatures";
import { HelpLink, type HelpSection } from "../../shared/HelpTip";
import { useWording } from "../../shared/useWording";
import { formatsForStudyPlan, scriptForStudyPlan } from "./formats";

/** Return the help sections that explain the import area, each configured format and the script. */
export function useImportHelp(): readonly HelpSection[] {
  const { t } = useWording();
  const { study_plan_script, study_plan_formats } = useWebFeatures();
  const formats = formatsForStudyPlan(study_plan_formats);
  const script = scriptForStudyPlan(study_plan_script);
  const importSection: HelpSection = {
    heading: (
      <HelpLink href="/docs/guide-profiles#importing-a-file">
        {t("Import")}
      </HelpLink>
    ),
    body: t(
      "Choose or drop one file. A profile file creates a separate profile after confirmation, or overwrites the profile that already has its name. All saved data replaces every profile in this browser after confirmation. A plan file asks for a profile name, then places its choices and completions when Structure of studies loads its programmes. Cancel leaves saved data unchanged.",
    ),
  };
  const formatSections: HelpSection[] = formats.map((format) => ({
    heading: <HelpLink href={format.guide}>{t(format.label)}</HelpLink>,
    body: t(format.help),
  }));
  const scriptSection: HelpSection | null = script
    ? {
        heading: <HelpLink href={script.guide}>{t(script.label)}</HelpLink>,
        body: t(script.help),
      }
    : null;
  return [
    importSection,
    ...formatSections,
    ...(scriptSection ? [scriptSection] : []),
  ];
}
