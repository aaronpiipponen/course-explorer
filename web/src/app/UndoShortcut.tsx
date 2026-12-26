/**
 * The Ctrl+Z and Cmd+Z handler and the step-change cleanup of the **Undo** action.
 *
 * The handler leaves the browser's own undo alone while there is nothing to undo, and it stays out
 * of a text field, a full-screen overlay or picker, and an active course drag. A refused undo
 * write shows as an error notice.
 */
import { useContext, useEffect } from "react";
import { StoreContext } from "../state/context";
import { ErrorNotice } from "../shared/ErrorNotice";
import { useAction } from "../shared/useAction";
import { useNotice } from "../shared/useNotice";
import { undoNoticeKey, useUndo } from "../shared/useUndo";
import { useWording } from "../shared/useWording";
import { UNDO_BLOCKING_SELECTORS } from "../shared/viewport";

/** Return whether one keydown event starts in a text field or a content-editable element. */
function editsText(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/** Mount the Ctrl+Z handler and the step-change cleanup of the **Undo** action. */
export function UndoShortcut() {
  const store = useContext(StoreContext);
  const notice = useNotice();
  const { undo } = useUndo();
  const { language } = useWording();
  const { runAction, error } = useAction();
  if (!store) throw new Error("Browser store provider is missing");
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "z") return;
      if (event.ctrlKey === event.metaKey) return;
      if (event.shiftKey || event.altKey) return;
      if (editsText(event.target)) return;
      if (document.body.classList.contains("course-dragging")) return;
      if (document.querySelector(UNDO_BLOCKING_SELECTORS)) return;
      if (!store.canUndo()) return;
      event.preventDefault();
      runAction(() => undo());
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [store, undo, runAction]);
  useEffect(() => {
    // Only the newest covered notice carries a valid **Undo**, so a step change clears the action
    // of the notice the previous revision showed while that notice keeps its words and timer.
    let revision = store.historyRevision();
    return store.subscribe(() => {
      const next = store.historyRevision();
      if (next === revision) return;
      const previousRevision = revision;
      revision = next;
      notice.clearAction(undoNoticeKey(previousRevision));
    });
  }, [notice, store]);
  return error ? <ErrorNotice error={error} language={language} /> : null;
}
