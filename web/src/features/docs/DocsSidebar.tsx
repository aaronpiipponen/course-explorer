/** Persistent config-driven wiki navigation with independently collapsible sections that open their own page. */
import { useEffect, useState } from "react";
import { docsAddress } from "../../../tools/wiki/address.mjs";
import {
  DOCS_PAGES,
  DOCS_SECTIONS,
  getDocsAncestors,
  type DocsPageId,
} from "./registry";

/**
 * Set a desktop entry's group from one click on its link: on the entry's own page the click
 * toggles the group, and on every other page it opens the group.
 */
function followBranch(
  open: boolean,
  onOwnPage: boolean,
  setOpen: (next: boolean) => void,
): void {
  if (onOwnPage) setOpen(!open);
  else if (!open) setOpen(true);
}

function SidebarBranch({
  id,
  pageId,
  ancestors,
  depth,
  mobile,
}: {
  id: DocsPageId;
  pageId: DocsPageId | null;
  ancestors: ReadonlySet<DocsPageId>;
  depth: number;
  mobile: boolean;
}) {
  const page = DOCS_PAGES[id];
  const routeOpen = pageId === id || ancestors.has(id);
  const [open, setOpen] = useState(routeOpen);
  useEffect(() => {
    if (routeOpen) setOpen(true);
  }, [routeOpen, pageId]);
  const hasChildren = page.children.length > 0;
  if (mobile && hasChildren)
    return (
      <div>
        <button
          type="button"
          className={`docs-branch-title${depth > 1 ? " sub" : ""}${open ? " open" : ""}`}
          data-depth={depth}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          <span>{page.nav}</span>
          <i aria-hidden="true">›</i>
        </button>
        <div className={`docs-subs${open ? " open" : ""}`} inert={!open}>
          <div>
            <a
              className={`sub${pageId === id ? " on" : ""}`}
              data-depth={depth + 1}
              href={docsAddress(id)}
              aria-current={pageId === id ? "page" : undefined}
            >
              Overview
            </a>
            {page.children.map((child) => (
              <SidebarBranch
                key={child}
                id={child}
                pageId={pageId}
                ancestors={ancestors}
                depth={depth + 1}
                mobile={mobile}
              />
            ))}
          </div>
        </div>
      </div>
    );
  return (
    <div>
      <a
        className={`${hasChildren ? "has" : ""}${depth > 1 ? " sub" : ""}${pageId === id ? " on" : ""}${open ? " open" : ""}`}
        data-depth={depth}
        href={docsAddress(id)}
        aria-current={pageId === id ? "page" : undefined}
        aria-expanded={hasChildren ? open : undefined}
        onClick={
          hasChildren
            ? () => followBranch(open, pageId === id, setOpen)
            : undefined
        }
      >
        {page.nav}
        {hasChildren && <i aria-hidden="true">›</i>}
      </a>
      {hasChildren && (
        <div className={`docs-subs${open ? " open" : ""}`} inert={!open}>
          <div>
            {page.children.map((child) => (
              <SidebarBranch
                key={child}
                id={child}
                pageId={pageId}
                ancestors={ancestors}
                depth={depth + 1}
                mobile={mobile}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Render the configured page tree and reveal the selected page's ancestors. */
export function DocsSidebar({
  pageId,
  mobile = false,
}: {
  pageId: DocsPageId | null;
  mobile?: boolean;
}) {
  const ancestors = new Set(pageId ? getDocsAncestors(pageId) : []);
  const currentSection = pageId ? DOCS_PAGES[pageId].section : null;
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () => new Set(currentSection ? [currentSection] : []),
  );
  useEffect(() => {
    if (!currentSection) return;
    setExpanded((previous) =>
      previous.has(currentSection)
        ? previous
        : new Set(previous).add(currentSection),
    );
  }, [currentSection, pageId]);
  const setSectionOpen = (title: string, open: boolean) =>
    setExpanded((previous) => {
      const next = new Set(previous);
      if (open) next.add(title);
      else next.delete(title);
      return next;
    });
  return (
    <aside className="docs-nav">
      <a
        className={`home${pageId === "home" ? " on" : ""}`}
        href={docsAddress("home")}
        aria-current={pageId === "home" ? "page" : undefined}
      >
        {DOCS_PAGES.home.nav}
      </a>
      {DOCS_SECTIONS.map((section) => {
        const open = expanded.has(section.title);
        const root = DOCS_PAGES[section.page];
        const hasChildren = root.children.length > 0;
        return (
          <div className="docs-nav-section" key={section.title}>
            <h6 className={pageId === section.page ? "on" : undefined}>
              {mobile ? (
                <button
                  className="docs-section-title"
                  type="button"
                  aria-expanded={open}
                  onClick={() => setSectionOpen(section.title, !open)}
                >
                  <span>{section.title}</span>
                  <i aria-hidden="true">›</i>
                </button>
              ) : (
                <a
                  className={`${hasChildren ? "has" : ""}${open ? " open" : ""}`}
                  href={docsAddress(section.page)}
                  aria-current={pageId === section.page ? "page" : undefined}
                  aria-expanded={hasChildren ? open : undefined}
                  onClick={
                    hasChildren
                      ? () =>
                          followBranch(open, pageId === section.page, (next) =>
                            setSectionOpen(section.title, next),
                          )
                      : undefined
                  }
                >
                  {section.title}
                  {hasChildren && <i aria-hidden="true">›</i>}
                </a>
              )}
            </h6>
            <div className={`docs-subs${open ? " open" : ""}`} inert={!open}>
              <div>
                {mobile && root.children.length > 0 && (
                  <a
                    className={`overview${pageId === section.page ? " on" : ""}`}
                    data-depth={1}
                    href={docsAddress(section.page)}
                    aria-current={pageId === section.page ? "page" : undefined}
                  >
                    Overview
                  </a>
                )}
                {root.children.map((id) => (
                  <SidebarBranch
                    key={id}
                    id={id}
                    pageId={pageId}
                    ancestors={ancestors}
                    depth={1}
                    mobile={mobile}
                  />
                ))}
              </div>
            </div>
          </div>
        );
      })}
    </aside>
  );
}
