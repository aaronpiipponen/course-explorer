/** Overlay list of the courses one module holds, with one action that adds them all. */
import { useRef } from "react";
import { createPortal } from "react-dom";
import type { CourseSummary, ModuleSummary } from "../../api/types";
import { moduleName } from "../../features/structure/presentation";
import { useFreeChoiceAdd } from "../../features/structure/useFreeChoiceAdd";
import { CourseListRow } from "../course/CourseListRow";
import { ErrorNotice } from "../ErrorNotice";
import { PickerOverlay } from "../PickerOverlay";
import { useAction } from "../useAction";
import { useScrollableList } from "../useScrollableList";
import { useWording } from "../useWording";

/** Render the member courses of one module in the overlay the Discover basis list uses. */
export function ModuleMemberList({
  module,
  members,
  open,
  onClose,
}: {
  module: ModuleSummary;
  members: readonly CourseSummary[];
  open: boolean;
  onClose: () => void;
}) {
  const { runAction, error } = useAction();
  const { language, t } = useWording();
  const freeChoice = useFreeChoiceAdd();
  const list = useRef<HTMLDivElement>(null);
  useScrollableList(list, [members.length, open]);
  const addAll = (
    <button
      className="pill-btn module-member-add"
      type="button"
      onClick={() =>
        runAction(() =>
          freeChoice.add(members.map((course) => course.group_id)),
        )
      }
    >
      {t("Add all module courses to structure")}
    </button>
  );
  return createPortal(
    <div className="module-member-overlay">
      <PickerOverlay
        open={open}
        onClose={onClose}
        eyebrow={`// ${moduleName(module, language)}`}
        cardClassName="expanded-list-picker"
        actions={addAll}
      >
        <p className="discover-total">
          {t(
            members.length === 1
              ? "total · {count} course"
              : "total · {count} courses",
            { count: members.length },
          )}
        </p>
        {error && <ErrorNotice error={error} language={language} />}
        <div className="discover-basis-list thin-scrollbar" ref={list}>
          {members.map((course) => (
            <CourseListRow key={course.group_id} course={course} reveal />
          ))}
        </div>
      </PickerOverlay>
    </div>,
    document.body,
  );
}
