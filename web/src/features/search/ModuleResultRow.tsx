/**
 * One module search result row and the module action menu its tap opens.
 *
 * The row shows the official type, code and name with every match mark, and the selected version's
 * credit amount when it states one. Its menu offers the shared module actions, and **Show courses**
 * answers from the one structure read this row makes when its menu first opens. The member
 * identities are the server's member set, resolved against the course cards the same report
 * carries, so no browser code decides membership.
 */
import { useRef, useState } from "react";
import type { ModuleSearchResult } from "../../api/types";
import { ErrorNotice } from "../../shared/ErrorNotice";
import { creditsText } from "../../shared/course/presentation";
import { ModuleMenu } from "../../shared/module/ModuleMenu";
import { useModuleMembers } from "../../shared/module/useModuleMembers";
import { useCourseMenuTrigger } from "../../shared/course/useCourseMenuTrigger";
import { useMediaQuery } from "../../shared/useMediaQuery";
import { PHONE_CONTENT_QUERY } from "../../shared/viewport";
import { useWording } from "../../shared/useWording";
import { searchMethodLabel } from "../../shared/wording";
import { moduleName, nodeWordingKind } from "../structure/presentation";

/** Render one module search result row with its match marks and module menu. */
export function ModuleResultRow({
  result,
  isFirst,
  isLast,
  onInteractionChange,
  onMenuOpen,
}: {
  result: ModuleSearchResult;
  isFirst: boolean;
  isLast: boolean;
  onInteractionChange: (active: boolean) => void;
  onMenuOpen: () => void;
}) {
  const { language, t } = useWording();
  const phone = useMediaQuery(PHONE_CONTENT_QUERY);
  const module = result.module;
  const [open, setOpen] = useState(false);
  const memberRead = useModuleMembers(module);
  const announced = useRef(false);
  const { tap, changeOpen } = useCourseMenuTrigger({
    open,
    onOpenChange: (value) => {
      setOpen(value);
      onInteractionChange(value);
      if (!value) return;
      if (!announced.current) {
        announced.current = true;
        onMenuOpen();
      }
      memberRead.begin();
    },
    phone,
    getRevealTarget: (trigger) =>
      phone ? trigger.closest<HTMLElement>(".module-card-shell") : null,
  });
  const kind = t(nodeWordingKind({ kind: "module", module }));
  const name = moduleName(module, language);
  const credit =
    module.credits_min === null ? null : creditsText(module, language);
  const label = [module.code ?? "", name, kind, credit]
    .concat(
      result.match_sources.map((source) => searchMethodLabel(source, language)),
    )
    .filter(Boolean)
    .join("; ");
  return (
    <article
      className={`module-card-shell${open ? " open" : ""}`}
      data-module-id={module.group_id}
      data-first={isFirst || undefined}
      data-last={isLast || undefined}
    >
      <ModuleMenu
        module={module}
        members={memberRead.members}
        membersDisabled={memberRead.membersDisabled}
        open={open}
        onOpenChange={changeOpen}
      >
        <button
          className="module-card result-columns"
          type="button"
          aria-label={label}
          {...tap}
        >
          <span className="module-facts">
            <span className="module-kind">{kind}</span>
            {credit !== null && <span className="course-credit">{credit}</span>}
          </span>
          <span className="course-code">
            <span className="course-code-text">{module.code ?? ""}</span>
          </span>
          <span className="course-name-cell">{name}</span>
          <span className="course-sources">
            {result.match_sources.map((source, index) => (
              <span
                className={index === 0 ? "primary" : ""}
                key={`${source}-${index}`}
              >
                {searchMethodLabel(source, language)}
              </span>
            ))}
          </span>
        </button>
      </ModuleMenu>
      {memberRead.error && (
        <ErrorNotice error={memberRead.error} language={language} />
      )}
    </article>
  );
}
