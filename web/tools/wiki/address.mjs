/** One address grammar shared by the wiki build, the documentation reader and the document writer. */

/** The page-id grammar every configured documentation page identity matches. */
export const PAGE_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

/**
 * Return the address of one documentation page and, when given, one decoded heading of it.
 *
 * The home page is the documentation index itself. Every other page is one path segment below
 * it. A heading is percent-encoded once, so every caller passes the decoded heading.
 */
export function docsAddress(pageId, heading) {
  const address = pageId === "home" ? "/docs" : `/docs/${pageId}`;
  return heading ? `${address}#${encodeURIComponent(heading)}` : address;
}

/**
 * Return the page identity a pathname addresses, or `null` for every other path.
 *
 * `/docs` is the home page and `/docs/<id>` is one page whose id matches `PAGE_ID_PATTERN`. The
 * caller checks the returned identity against the page registry, because only the registry knows
 * which pages exist.
 */
export function docsPageAt(pathname) {
  if (pathname === "/docs") return "home";
  if (!pathname.startsWith("/docs/")) return null;
  const pageId = pathname.slice("/docs/".length);
  if (pageId === "home" || !PAGE_ID_PATTERN.test(pageId)) return null;
  return pageId;
}

/** Return the title one documentation page gives the document. */
export function docsTitle(page) {
  return page.id === "home"
    ? "Docs · course-explorer"
    : `${page.title} · course-explorer docs`;
}
