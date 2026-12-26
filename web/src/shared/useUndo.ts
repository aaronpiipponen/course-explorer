/**
 * The one hook that turns a covered profile action into an undoable notice and runs an undo.
 *
 * Every covered action shows its notice through `show`, which keys it by the history revision and
 * puts **Undo** in the notice's action slot. No notice outside this hook carries an undo action.
 * Each covered notice keeps its own timer. The notice of the undone action and the notice of a
 * refused undo carry no action and no key, so they stack with their own timers.
 */
import { useCallback, useContext, useMemo } from "react";
import { StoreContext } from "../state/context";
import type { DisplayLanguage } from "../state/types";
import type { NoticeAction, NoticeOptions } from "./noticeContext";
import { useNotice } from "./useNotice";
import { uiText } from "./wording";

/** Return the notice key of the covered action shown at one history revision. */
export function undoNoticeKey(revision: number): string {
  return `undo:${revision}`;
}

/** Return the covered-action notice and the undo it offers. */
export function useUndo(): {
  undo(): void;
  show(
    text: (language: DisplayLanguage) => string,
    options?: NoticeOptions,
  ): void;
} {
  const store = useContext(StoreContext);
  const notice = useNotice();
  if (!store) throw new Error("Browser store provider is missing");

  const undo = useCallback(() => {
    const revision = store.historyRevision();
    notice.dismiss(undoNoticeKey(revision));
    const result = store.undo();
    if (result.kind === "empty") return;
    if (result.kind === "refused") {
      notice.show((messageLanguage) =>
        uiText(
          messageLanguage,
          "Nothing was undone: the plan changed in another browser tab",
        ),
      );
      return;
    }
    const label = result.label;
    notice.show((messageLanguage) =>
      uiText(messageLanguage, "Undone: {action}", {
        action: label(messageLanguage),
      }),
    );
  }, [notice, store]);

  const action = useMemo<NoticeAction>(
    () => ({
      label: (messageLanguage) => uiText(messageLanguage, "Undo"),
      run: () => undo(),
    }),
    [undo],
  );

  const show = useCallback(
    (
      text: (language: DisplayLanguage) => string,
      options: NoticeOptions = {},
    ) =>
      notice.show(text, action, {
        ...options,
        key: undoNoticeKey(store.historyRevision()),
      }),
    [action, notice, store],
  );

  return { undo, show };
}
