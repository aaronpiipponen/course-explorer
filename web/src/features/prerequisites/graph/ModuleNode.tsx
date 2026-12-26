/** Compact prerequisite-module box with graph-only marks, a version-year tag and the module action menu. */
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { useEffect, useRef, useState } from "react";
import { useProfileSelector } from "../../../state/useProfileSelector";
import { toggleNodeCompleted, toggleNodeExcluded } from "../actions";
import { useAction } from "../../../shared/useAction";
import type { GraphNodeData } from "./CourseNode";
import { ErrorNotice } from "../../../shared/ErrorNotice";
import { useWording } from "../../../shared/useWording";
import { ModuleMenu } from "../../../shared/module/ModuleMenu";
import { useCourseMenuTrigger } from "../../../shared/course/useCourseMenuTrigger";
import { yearLabel } from "./fallbackNotes";
import { useGraphMenuCentering } from "./useGraphMenuCentering";
import { useGraphNodeHeight } from "./usePhoneGraphSizes";

/** Render one module boundary node with its marks and action menu. */
export function ModuleNode({ data }: NodeProps & { data: GraphNodeData }) {
  const markKey = data.markKey;
  const rootRef = useRef<HTMLDivElement>(null);
  useGraphNodeHeight(rootRef, data.phone, data.id, data.onNodeHeight);
  const { value: completedAny } = useProfileSelector(
    (state) =>
      markKey !== null &&
      state.prerequisites.completedNodeKeys.includes(markKey),
  );
  const { value: excluded, store } = useProfileSelector(
    (state) =>
      markKey !== null &&
      state.prerequisites.excludedNodeKeys.includes(markKey),
  );
  const manuallyCompleted = completedAny && !excluded;
  const { runAction, error } = useAction();
  const { language, t } = useWording();
  const state = data.state;
  const module = data.module!;
  const [open, setOpen] = useState(false);
  const onMenuOpen = useGraphMenuCentering(data.phone);
  useEffect(() => {
    if (data.interactionDisabled) setOpen(false);
  }, [data.interactionDisabled]);
  const { tap, changeOpen } = useCourseMenuTrigger({
    open,
    onOpenChange: (value) => {
      setOpen(value);
      data.onNodeOpen(data.id, value);
    },
    phone: data.phone,
    getRevealTarget: (trigger) =>
      data.phone ? trigger.closest<HTMLElement>(".graph-module") : null,
    onMenuOpen,
  });
  return (
    <div
      ref={rootRef}
      inert={data.interactionDisabled}
      className={`graph-module${manuallyCompleted || state?.completed_by_courses ? " done" : ""}${excluded ? " excl" : ""}`}
    >
      <Handle type="target" position={Position.Top} />
      <ModuleMenu
        module={module}
        members={data.members ?? []}
        open={open}
        onOpenChange={changeOpen}
      >
        <button
          className="tile-trigger"
          type="button"
          aria-label={t("{code} {name}", {
            code: module.code ?? "",
            name: data.title,
          })}
          {...tap}
        />
      </ModuleMenu>
      <div className="graph-module-body">
        <span className="graph-module-line">
          <span className="code">{t("module")}</span>
        </span>
        <b>{data.title}</b>
        <span className="graph-module-facts">
          <span>{data.subtitle}</span>
          {data.fallbackYear !== undefined && (
            <i className="tile-tag" title={t("Module version of another year")}>
              {yearLabel(data.fallbackYear)}
            </i>
          )}
        </span>
        {state?.completed_by_courses && !manuallyCompleted && (
          <i className="tile-tag">{t("fulfilled")}</i>
        )}
      </div>
      <div className="tile-actions nodrag nopan nowheel">
        <button
          type="button"
          className={manuallyCompleted ? "is-done" : ""}
          aria-pressed={manuallyCompleted}
          onClick={() =>
            markKey !== null &&
            runAction(() => toggleNodeCompleted(store, markKey))
          }
        >
          {t(manuallyCompleted ? "Completed (course)" : "Complete (course)")}
        </button>
        <button
          type="button"
          className={excluded ? "is-excl" : ""}
          aria-pressed={excluded}
          onClick={() =>
            markKey !== null &&
            runAction(() => toggleNodeExcluded(store, markKey))
          }
        >
          {t(excluded ? "Excluded" : "Exclude")}
        </button>
      </div>
      {error && <ErrorNotice error={error} language={language} />}
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}
