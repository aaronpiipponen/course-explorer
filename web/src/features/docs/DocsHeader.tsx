/** Wiki header with native home and app links and the local docs search. */
import { useRef, type MouseEvent } from "react";
import { docsAddress } from "../../../tools/wiki/address.mjs";
import { DocsSearch } from "./DocsSearch";
import { DOCS_REPOSITORY_URL } from "./repository";
import { BrandMark } from "../../shared/BrandMark";
import { GITHUB_MARK } from "../../shared/icons";
import { useHeaderHeight } from "../../shared/useHeaderHeight";
import { PAGE_PATH } from "../../app/usePage";

/** Render the wiki header and its desktop search and repository controls. */
export function DocsHeader({
  returnToApp,
  mobile,
}: {
  returnToApp: () => void;
  mobile: boolean;
}) {
  const headerRef = useRef<HTMLElement>(null);
  useHeaderHeight(headerRef, "--docs-header-height");
  const returnOnOrdinaryClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    returnToApp();
  };
  return (
    <header className="docs-header" ref={headerRef}>
      <div className="docs-header-start">
        <div className="docs-brand">
          <a
            className="docs-logo"
            href={PAGE_PATH.app}
            onClick={returnOnOrdinaryClick}
          >
            <BrandMark />
          </a>
          <a className="docs-home-link" href={docsAddress("home")}>
            Docs
          </a>
        </div>
        {!mobile && <DocsSearch />}
      </div>
      <div className="docs-right">
        {!mobile && (
          <a
            className="docs-button docs-github"
            href={DOCS_REPOSITORY_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            {GITHUB_MARK}
            GitHub
          </a>
        )}
        <a
          className="docs-button primary"
          href={PAGE_PATH.app}
          onClick={returnOnOrdinaryClick}
        >
          Return to app
        </a>
      </div>
    </header>
  );
}
