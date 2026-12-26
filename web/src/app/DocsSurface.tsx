/** Docs route loader that keeps the server-rendered page visible until the docs shell is ready. */
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { uiText } from "../shared/wording";

/** The docs shell's one prop, repeated here so the app shell needs no static import of it. */
type DocsShellComponent = ComponentType<{ returnToApp: () => void }>;

let loadedShell: DocsShellComponent | null = null;

/**
 * Render the server document's docs page while the docs chunk loads.
 *
 * The static HTML stays usable when the chunk fails, so a stale build costs the interactive docs
 * controls rather than the page itself.
 */
export function DocsSurface({
  servedPage,
  returnToApp,
}: {
  servedPage: ReactNode;
  returnToApp: () => void;
}) {
  const [DocsShell, setDocsShell] = useState<DocsShellComponent | null>(
    () => loadedShell,
  );
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (loadedShell !== null) return;
    let active = true;
    import("../features/docs/DocsShell")
      .then((module) => {
        loadedShell = module.DocsShell;
        if (active) setDocsShell(() => module.DocsShell);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);
  if (DocsShell !== null) return <DocsShell returnToApp={returnToApp} />;
  if (servedPage !== null) return servedPage;
  return (
    <main className="docs-shell docs-loading" role="status">
      {uiText(
        "en",
        failed
          ? "Documentation could not load. Reload the page."
          : "Loading documentation…",
      )}
    </main>
  );
}
