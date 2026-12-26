/** UI action error boundary: report a thrown error or a rejected action as its error. */
import { useEffect, useState } from "react";

/**
 * `clearAfterMs` makes a failure message disappear by itself after that long.
 * A synchronous action reports a throw, and an action that returns a Promise reports its rejection.
 */
export function useAction(clearAfterMs?: number): {
  runAction: (action: () => void | Promise<void>) => void;
  error: Error | null;
} {
  const [error, setError] = useState<Error | null>(null);
  useEffect(() => {
    if (!error || clearAfterMs === undefined) return;
    const timer = setTimeout(() => setError(null), clearAfterMs);
    return () => clearTimeout(timer);
  }, [error, clearAfterMs]);
  return {
    error,
    runAction(action) {
      const fail = (caught: unknown) =>
        setError(caught instanceof Error ? caught : new Error(String(caught)));
      try {
        const result = action();
        if (result instanceof Promise) {
          result.then(() => setError(null), fail);
          return;
        }
        setError(null);
      } catch (caught) {
        fail(caught);
      }
    },
  };
}
