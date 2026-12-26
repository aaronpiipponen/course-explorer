/**
 * One Recommended modules row and the module action menu its tap opens.
 *
 * The row draws the cells of a course row: the official type and the credit amount where a course
 * shows its activity, the module code and name, and one similarity meter. Selecting anywhere in the
 * row opens the module menu, whose **Show courses** answers from the same one structure read this
 * row makes when its menu first opens.
 */
import { useId, useState } from "react";
import type { RecommendedModule } from "../../api/types";
import { ErrorNotice } from "../../shared/ErrorNotice";
import { creditsText } from "../../shared/course/presentation";
import { useCourseMenuTrigger } from "../../shared/course/useCourseMenuTrigger";
import { ModuleMenu } from "../../shared/module/ModuleMenu";
import { useModuleMembers } from "../../shared/module/useModuleMembers";
import { useMediaQuery } from "../../shared/useMediaQuery";
import { PHONE_CONTENT_QUERY } from "../../shared/viewport";
import { useWording } from "../../shared/useWording";
import { moduleName, nodeWordingKind } from "../structure/presentation";
import { DiscoverMeter } from "./DiscoverMeter";
import { DiscoverRowButton } from "./DiscoverRowButton";

/** Render one module recommendation row with its similarity meter and module menu. */
export function DiscoverModuleRow({ result }: { result: RecommendedModule }) {
  const { language, t } = useWording();
  const phone = useMediaQuery(PHONE_CONTENT_QUERY);
  const module = result.module;
  const [open, setOpen] = useState(false);
  const memberRead = useModuleMembers(module);
  const { tap, changeOpen } = useCourseMenuTrigger({
    open,
    onOpenChange: (value) => {
      setOpen(value);
      if (value) memberRead.begin();
    },
    phone,
    getRevealTarget: (trigger) =>
      phone ? trigger.closest<HTMLElement>(".course-card-shell") : null,
  });
  const kind = t(nodeWordingKind({ kind: "module", module }));
  const name = moduleName(module, language);
  const credit =
    module.credits_min === null ? null : creditsText(module, language);
  const metersId = useId();
  const label = [module.code ?? "", name, kind, credit]
    .filter(Boolean)
    .join("; ");
  return (
    <article
      className={`course-card-shell course-row${open ? " open" : ""}`}
      data-module-id={module.group_id}
    >
      <ModuleMenu
        module={module}
        members={memberRead.members}
        membersDisabled={memberRead.membersDisabled}
        open={open}
        onOpenChange={changeOpen}
      >
        <DiscoverRowButton
          {...tap}
          type="button"
          cardClassName="course-card compact-result-card discover-module-card result-columns"
          aria-label={label}
          rowClassName="discover-result-row"
          dataAttributes={{}}
          meters={
            <span className="discover-result-meters" id={metersId}>
              <DiscoverMeter
                label={t("Similarity")}
                value={result.relatedness}
              />
            </span>
          }
          metersId={metersId}
        >
          <span className="course-comparison" />
          <span className="course-code">
            <span className="course-code-text">{module.code ?? ""}</span>
          </span>
          <span className="course-name course-name-cell">{name}</span>
          <span className="course-meta course-meta-cell">
            <span className="module-kind">{kind}</span>
            {credit !== null && <span className="course-credit">{credit}</span>}
          </span>
          <span className="course-state-cell" />
          <span className="course-source-cell" />
        </DiscoverRowButton>
      </ModuleMenu>
      {memberRead.error && (
        <ErrorNotice error={memberRead.error} language={language} />
      )}
    </article>
  );
}
