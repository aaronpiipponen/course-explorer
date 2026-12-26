/** Shared Unplaced studies addition for the route panel's and module member list's add-all actions. */
import { useContext } from "react";
import { StoreContext } from "../../state/context";
import type { DisplayLanguage } from "../../state/types";
import { addCoursesToFreeChoice } from "../../state/course-actions";
import { useNotice } from "../../shared/useNotice";
import { useUndo } from "../../shared/useUndo";
import { uiText } from "../../shared/wording";
import { unplacedLink } from "../../shared/course/unplacedLinks";

/** Return the shared addition action, which reports the count the latest saved selection gained. */
export function useFreeChoiceAdd(): { add(ids: readonly string[]): void } {
  const store = useContext(StoreContext);
  const notice = useNotice();
  const undo = useUndo();
  if (!store) throw new Error("Browser store provider is missing");
  const countText = (language: DisplayLanguage, count: number): string =>
    count === 0
      ? uiText(language, "No courses added. Selection unchanged.")
      : count === 1
        ? uiText(language, "Added {count} course to Unplaced studies", {
            count,
          })
        : uiText(language, "Added {count} courses to Unplaced studies", {
            count,
          });
  return {
    add: (ids: readonly string[]) => {
      // The label formatter reads the count the write returned, so a step names what it added.
      let count = 0;
      const text = (language: DisplayLanguage) => countText(language, count);
      store.recordStep(text, () => {
        count = addCoursesToFreeChoice(store, ids);
      });
      if (count === 0) {
        notice.show(text);
        return;
      }
      undo.show(text, { link: unplacedLink });
    },
  };
}
