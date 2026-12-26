/** Docs route shell joining path routing, persistent navigation, article and table of contents. */
import { useEffect, useRef, useState } from "react";
import { docsPageAt, docsTitle } from "../../../tools/wiki/address.mjs";
import { useReducedMotion } from "../../shared/useReducedMotion";
import { DOCS_PAGES, isDocsPageId } from "./registry";
import { openDocsAddress, useDocsRoute } from "./useDocsRoute";
import { DocsHeader } from "./DocsHeader";
import { DocsSidebar } from "./DocsSidebar";
import { DocsArticle } from "./DocsArticle";
import { DocsMenu } from "./DocsMenu";
import { useMediaQuery } from "../../shared/useMediaQuery";
import { PHONE_SHELL_QUERY } from "../../shared/viewport";
import { DocsToc } from "./DocsToc";

/** Render the documentation route with responsive navigation and heading links. */
export function DocsShell({ returnToApp }: { returnToApp: () => void }) {
  const { pageId, heading } = useDocsRoute();
  const mobile = useMediaQuery(PHONE_SHELL_QUERY);
  const [menuOpen, setMenuOpen] = useState(false);
  const reducedMotion = useReducedMotion();
  const previousPage = useRef(pageId);
  const navigated = useRef(false);
  if (previousPage.current !== pageId) navigated.current = true;
  const appTitle = useRef(document.title);
  useEffect(() => {
    setMenuOpen(false);
  }, [pageId]);
  useEffect(() => {
    document.documentElement.classList.toggle("docs-menu-open", menuOpen);
    return () => document.documentElement.classList.remove("docs-menu-open");
  }, [menuOpen]);
  useEffect(() => {
    document.documentElement.classList.add("docs-active");
    return () => {
      document.documentElement.classList.remove("docs-active");
      document.title = appTitle.current;
    };
  }, []);
  useEffect(() => {
    const followDocsLink = (event: MouseEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest<HTMLAnchorElement>('a[href^="/docs"]');
      if (!link || !link.closest(".docs-shell")) return;
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const url = new URL(link.href, location.href);
      const targetPage = docsPageAt(url.pathname);
      if (targetPage === null || !isDocsPageId(targetPage)) return;
      event.preventDefault();
      openDocsAddress(`${url.pathname}${url.hash}`);
    };
    document.addEventListener("click", followDocsLink);
    return () => document.removeEventListener("click", followDocsLink);
  }, []);
  useEffect(() => {
    document.title = docsTitle(DOCS_PAGES[pageId]);
    if (previousPage.current !== pageId) {
      window.scrollTo({ top: 0 });
      previousPage.current = pageId;
    }
    if (heading)
      requestAnimationFrame(() =>
        document.getElementById(heading)?.scrollIntoView({
          behavior: reducedMotion ? "instant" : "smooth",
        }),
      );
  }, [pageId, heading, reducedMotion]);
  return (
    <div className={`docs-shell${navigated.current ? " docs-navigated" : ""}`}>
      <DocsHeader returnToApp={returnToApp} mobile={mobile} />
      {mobile && (
        <DocsMenu
          open={menuOpen}
          pageId={pageId}
          onClose={() => setMenuOpen(false)}
        />
      )}
      <div className={`docs-layout${pageId === "home" ? " nohome" : ""}`}>
        {!mobile && <DocsSidebar pageId={pageId} />}
        <main>
          <DocsArticle
            pageId={pageId}
            mobile={mobile}
            menuOpen={menuOpen}
            onOpenMenu={() => setMenuOpen(true)}
          />
        </main>
        <DocsToc pageId={pageId} />
      </div>
    </div>
  );
}
