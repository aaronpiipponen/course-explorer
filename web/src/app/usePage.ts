/**
 * The app, documentation, feedback and scanner paths as browser history state, independent of the
 * persistent browser profile.
 */
import { useCallback, useEffect, useLayoutEffect, useState } from "react";

/** One page the site can show. */
export type Page = "app" | "docs" | "feedback" | "scan";

function resetWindowScroll(): void {
  window.scrollTo(0, 0);
}

/** Return the page the site serves for one pathname. */
export function pageAt(pathname: string): Page {
  if (pathname === "/docs" || pathname.startsWith("/docs/")) return "docs";
  if (pathname === "/feedback") return "feedback";
  if (pathname === "/scan") return "scan";
  return "app";
}

/** The browser history path of each page. */
export const PAGE_PATH: Record<Page, string> = {
  app: "/",
  docs: "/docs",
  feedback: "/feedback",
  scan: "/scan",
};

/** Track page navigation and reset the app entrance state. */
export function usePage(): {
  page: Page;
  entranceKey: number;
  navigate: (page: Page) => void;
} {
  const [page, setPage] = useState<Page>(() => pageAt(location.pathname));
  const [entranceKey, setEntranceKey] = useState(0);
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("app-active", page === "app");
    // The shell scrolls its panes inside a document with no page scroll. A window offset the
    // browser keeps when the app opens or is restored puts the shell's top above the screen.
    if (page === "app") resetWindowScroll();
    return () => document.documentElement.classList.remove("app-active");
  }, [page]);
  const navigate = useCallback(
    (next: Page) => {
      if (next === page) return;
      history.pushState({}, "", PAGE_PATH[next]);
      setPage(next);
      if (page !== "app" && next === "app") setEntranceKey((key) => key + 1);
    },
    [page],
  );
  useEffect(() => {
    const pop = () => {
      const next = pageAt(location.pathname);
      setPage((previous) => {
        if (previous !== "app" && next === "app")
          setEntranceKey((key) => key + 1);
        return next;
      });
    };
    const show = () => {
      // The app's entrance is the root path alone. A restored documentation, feedback or scanner
      // page keeps its own scroll position.
      if (location.pathname === "/") {
        resetWindowScroll();
        setEntranceKey((key) => key + 1);
      }
    };
    window.addEventListener("popstate", pop);
    window.addEventListener("pageshow", show);
    return () => {
      window.removeEventListener("popstate", pop);
      window.removeEventListener("pageshow", show);
    };
  }, []);
  return { page, entranceKey, navigate };
}
