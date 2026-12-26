/** Persistent application chrome: brand, cyclic-tab entry points, GitHub, docs and profile language. */
import { useRef } from "react";
import { visibleTabs, effectiveTab } from "./tabs";
import { ProfileButton } from "../features/profiles/ProfileButton";
import { LanguageSwitch } from "../shared/LanguageSwitch";
import { setActiveTab, useActiveTab } from "./sessionTab";
import { useAction } from "../shared/useAction";
import { ErrorNotice } from "../shared/ErrorNotice";
import { useHeaderHeight } from "../shared/useHeaderHeight";
import { useWording } from "../shared/useWording";
import { BrandMark } from "../shared/BrandMark";
import { GITHUB_MARK } from "../shared/icons";
import { useWebFeatures } from "./useWebFeatures";
import { PAGE_PATH } from "./usePage";

/** Render the application header and its navigation controls. */
export function TopBar({
  repositoryUrl,
  openDocs,
  openFeedback,
}: {
  repositoryUrl: string;
  openDocs: () => void;
  openFeedback: () => void;
}) {
  const storedTab = useActiveTab();
  const { embeddings_enabled, prerequisites_enabled } = useWebFeatures();
  const features = { embeddings_enabled, prerequisites_enabled };
  const activeTab = effectiveTab(storedTab, features);
  const { runAction, error } = useAction();
  const { language, t } = useWording();
  const headerRef = useRef<HTMLElement>(null);
  useHeaderHeight(headerRef, "--app-header-height");
  return (
    <header className="topbar" ref={headerRef}>
      <BrandMark site />
      <nav aria-label={t("Main navigation")}>
        {visibleTabs(features).map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={activeTab === tab.id ? "nav-tab active" : "nav-tab"}
            onClick={() => runAction(() => setActiveTab(tab.id))}
          >
            {t(tab.labelKey)}
          </button>
        ))}
      </nav>
      <div className="topbar-actions">
        <a
          className="docs-link github-link"
          href={repositoryUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          {GITHUB_MARK}
          {t("GitHub")}
        </a>
        <a
          className="docs-link"
          href={PAGE_PATH.feedback}
          onClick={(event) => {
            event.preventDefault();
            openFeedback();
          }}
        >
          {t("Feedback")}
        </a>
        <a
          className="docs-link"
          href={PAGE_PATH.docs}
          onClick={(event) => {
            event.preventDefault();
            openDocs();
          }}
        >
          {t("Docs")}
        </a>
        <ProfileButton />
        <LanguageSwitch />
      </div>
      {error && <ErrorNotice error={error} language={language} />}
    </header>
  );
}
