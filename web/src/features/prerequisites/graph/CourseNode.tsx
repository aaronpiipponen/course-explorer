/** Canonical course node with shared menu, official link, and shared completion state. */
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { useEffect, useRef, useState } from "react";
import { useProfileSelector } from "../../../state/useProfileSelector";
import { CourseTile } from "../../../shared/course/CourseTile";
import { useCourseCompletion } from "../../../shared/course/useCourseCompletion";
import { useWording } from "../../../shared/useWording";
import type { ModelNode } from "./model";
import { useGraphMenuCentering } from "./useGraphMenuCentering";
import { useGraphNodeHeight } from "./usePhoneGraphSizes";

/** The common node payload of the prerequisite drawing. */
export type GraphNodeData = ModelNode & {
  onCourseExclude: (id: string) => void;
  onNodeOpen: (id: string, open: boolean) => void;
  onNodeHeight: (id: string, height: number) => void;
  phone: boolean;
  timeout: boolean;
  interactionDisabled: boolean;
};
/** Render one canonical course node with its menu and completion state. */
export function CourseNode({ data }: NodeProps & { data: GraphNodeData }) {
  const course = data.course!;
  const { value: completed } = useProfileSelector((state) =>
    state.completedCourseIds.includes(course.group_id),
  );
  const { value: excluded } = useProfileSelector((state) =>
    state.prerequisites.excludedCourseIds.includes(course.group_id),
  );
  const { value: selectedOnly } = useProfileSelector(
    (state) =>
      state.prerequisites.basis === "selected" &&
      state.selectedCourseIds.includes(course.group_id) &&
      !state.completedCourseIds.includes(course.group_id),
  );
  const { t } = useWording();
  const onMenuOpen = useGraphMenuCentering(data.phone);
  const [open, setOpen] = useState(false);
  const completeRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  useGraphNodeHeight(rootRef, data.phone, data.id, data.onNodeHeight);
  const completion = useCourseCompletion(
    course,
    () => completeRef.current?.focus(),
    "added-only",
  );
  useEffect(() => {
    if (data.interactionDisabled) setOpen(false);
  }, [data.interactionDisabled]);
  return (
    <div
      ref={rootRef}
      inert={data.interactionDisabled}
      className={`graph-course${data.root ? " root" : ""}${data.inferred ? " inferred" : ""}${data.active ? "" : " inactive"}${completed ? " done" : ""}${excluded ? " excl" : ""}${selectedOnly ? " sel" : ""}`}
    >
      <Handle type="target" position={Position.Top} />
      <CourseTile
        course={course}
        open={open}
        onOpenChange={(value) => {
          setOpen(value);
          data.onNodeOpen(data.id, value);
        }}
        onMenuOpen={onMenuOpen}
        tags={
          <>
            {data.inferred && (
              <i className="tile-tag inferred-tag">{t("inferred")}</i>
            )}
            {data.timeout && (
              <i className="tile-tag timeout-tag">{t("timeout")}</i>
            )}
          </>
        }
        actions={
          <>
            <button
              ref={completeRef}
              type="button"
              className={completed ? "is-done" : ""}
              aria-pressed={completed}
              aria-label={t(completed ? "Remove completion" : "Mark completed")}
              onClick={completion.toggle}
            >
              {t(completed ? "Completed (course)" : "Complete (course)")}
            </button>
            <button
              type="button"
              className={excluded ? "is-excl" : ""}
              aria-pressed={excluded}
              onClick={() => data.onCourseExclude(course.group_id)}
            >
              {t(excluded ? "Excluded" : "Exclude")}
            </button>
          </>
        }
      />
      {completion.dialog}
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}
