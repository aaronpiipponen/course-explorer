/** Phone bottom navigation over the served tabs plus the More sheet for the shared controls. */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type RefObject,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { effectiveTab, visibleTabs } from "./tabs";
import type { TabId } from "../state/types";
import { setActiveTab, useActiveTab } from "./sessionTab";
import { useAction } from "../shared/useAction";
import { useWording } from "../shared/useWording";
import { useWebFeatures } from "./useWebFeatures";
import { ErrorNotice } from "../shared/ErrorNotice";
import { PAGE_PATH } from "./usePage";
import { ProfileButton } from "../features/profiles/ProfileButton";
import { LanguageSwitch } from "../shared/LanguageSwitch";
import {
  COMPARE_ICON,
  DISCOVER_ICON,
  GITHUB_MARK,
  GRAPH_ICON,
  MORE_ICON,
  SEARCH_ICON,
  STRUCTURE_ICON,
} from "../shared/icons";
import { AppFooter } from "./AppFooter";
import {
  PHONE_RISE_EASE,
  PHONE_RISE_SECONDS,
  usePhoneSurfaceClosing,
} from "../shared/phoneMotion";
import { useMediaQuery } from "../shared/useMediaQuery";
import { isUnhandledEscape } from "../shared/escape";
import { OVERLAY_SELECTORS, PHONE_SHELL_QUERY } from "../shared/viewport";
import {
  phoneTabsHideIsSuppressed,
  setPhoneTabsHidden,
} from "../shared/phoneTabs";
import { usePhoneTabsOnClose } from "../shared/usePhoneTabsOnClose";
import { useReducedMotion } from "../shared/useReducedMotion";

// A vertical scroll hides the bottom bar after this much travel, and reveals it on upward travel.
const PHONE_TABS_SCROLL_TRAVEL = 6;
const PHONE_TABS_SCROLL_QUIET_MS = 260;
// Hiding the bar grows the viewport by the bar's own space. Keeping at least that space plus this
// margin below the current position means the clamp cannot look like an upward scroll and reveal
// the bar again.
const PHONE_TABS_BOTTOM_MARGIN = 24;
// Keep the bar from disappearing on the first small downward adjustment at the top.
const PHONE_TABS_TOP_QUIET_PX = 24;
// A fast scroll can rubber-band upward at the bottom. Keep the bar hidden inside this bottom zone
// so that bounce is not treated as a deliberate scroll up.
const PHONE_TABS_BOTTOM_QUIET_PX = 48;

/**
 * Hide the phone bottom bar while a scroll surface moves down, and restore it at the top or on the
 * way up.
 */
function usePhoneTabsAutoHide(
  activeTab: TabId,
  barRef: RefObject<HTMLElement | null>,
) {
  const setHidden = useCallback((hidden: boolean) => {
    setPhoneTabsHidden(hidden);
  }, []);
  useEffect(() => {
    const media = window.matchMedia(PHONE_SHELL_QUERY);
    const lastTop = new WeakMap<Element, number>();
    let quietUntil = 0;
    const onScroll = (event: Event) => {
      if (!media.matches) {
        setHidden(false);
        return;
      }
      const target =
        event.target === document ? document.scrollingElement : event.target;
      if (!(target instanceof HTMLElement)) return;
      const top = Math.max(0, target.scrollTop);
      const previous = lastTop.get(target);
      lastTop.set(target, top);
      // A course drag records the moved position alone, so autoscroll freezes the bar instead of
      // hiding or revealing it underneath the contact.
      if (document.body.classList.contains("course-dragging")) return;
      if (top <= 0) {
        setHidden(false);
        return;
      }
      if (previous === undefined) return;
      if (top > previous + PHONE_TABS_SCROLL_TRAVEL) {
        if (top < PHONE_TABS_TOP_QUIET_PX) return;
        if (quietUntil > performance.now() || phoneTabsHideIsSuppressed())
          return;
        // Downward scrolling inside an overlay must not resize that overlay underneath the finger.
        if (
          target instanceof Element &&
          target.closest(OVERLAY_SELECTORS.phoneTabs)
        )
          return;
        // The card reveal scrolls a result under its open menu. The bar stays so the menu keeps the
        // place the reveal measured.
        if (document.querySelector(".course-menu")) return;
        const barSpace = barRef.current?.getBoundingClientRect().height;
        if (barSpace === undefined) return;
        if (
          target.scrollHeight - target.clientHeight - top <
          barSpace + PHONE_TABS_BOTTOM_MARGIN
        )
          return;
        setHidden(true);
        quietUntil = performance.now() + PHONE_TABS_SCROLL_QUIET_MS;
      } else if (top < previous - PHONE_TABS_SCROLL_TRAVEL) {
        if (
          top + target.clientHeight >=
          target.scrollHeight - PHONE_TABS_BOTTOM_QUIET_PX
        )
          return;
        setHidden(false);
        quietUntil = performance.now() + PHONE_TABS_SCROLL_QUIET_MS;
      }
    };
    const sync = () => {
      if (!media.matches) setHidden(false);
    };
    document.addEventListener("scroll", onScroll, true);
    media.addEventListener("change", sync);
    return () => {
      document.removeEventListener("scroll", onScroll, true);
      media.removeEventListener("change", sync);
      setHidden(false);
    };
  }, [barRef, setHidden]);
  useEffect(() => {
    setHidden(false);
  }, [activeTab, setHidden]);
}

const TAB_ICONS: Record<TabId, ReactElement> = {
  search: SEARCH_ICON,
  compare: COMPARE_ICON,
  prerequisites: GRAPH_ICON,
  discover: DISCOVER_ICON,
  structure: STRUCTURE_ICON,
};

/** Render the phone tab bar and its More sheet. */
export function PhoneTabBar({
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
  const reducedMotion = useReducedMotion();
  const barRef = useRef<HTMLElement>(null);
  usePhoneTabsAutoHide(activeTab, barRef);
  const [moreOpen, setMoreOpen] = useState(false);
  const phone = useMediaQuery(PHONE_SHELL_QUERY);
  usePhoneTabsOnClose(moreOpen);
  usePhoneSurfaceClosing(moreOpen);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const closeMore = useCallback(() => {
    setMoreOpen(false);
    moreButtonRef.current?.focus();
  }, []);
  useEffect(() => {
    if (!phone) setMoreOpen(false);
  }, [phone]);
  useEffect(() => {
    if (!moreOpen) setProfileOpen(false);
  }, [moreOpen]);
  // The profile panel expands before its scrollbar exists. A sheet that would overflow reserves the
  // scrollbar before the expansion, so the fully open panel never reflows its scrollbar into place.
  useLayoutEffect(() => {
    if (!profileOpen || sheetRef.current === null) return;
    const sheet = sheetRef.current;
    sheet.classList.add("phone-more-measuring");
    const overflows = sheet.scrollHeight > sheet.clientHeight + 1;
    sheet.classList.toggle("phone-more-profile-scroll", overflows);
    sheet.classList.remove("phone-more-measuring");
    return () => {
      sheet.classList.remove("phone-more-profile-scroll");
      sheet.classList.remove("phone-more-measuring");
    };
  }, [profileOpen]);
  useEffect(() => {
    if (!moreOpen) return;
    closeRef.current?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (!isUnhandledEscape(event)) return;
      closeMore();
    };
    document.addEventListener("keydown", keydown);
    return () => document.removeEventListener("keydown", keydown);
  }, [moreOpen, closeMore]);
  return (
    <>
      <nav
        ref={barRef}
        className="phone-tabbar"
        aria-label={t("Main navigation")}
      >
        {visibleTabs(features).map((tab) => {
          const current = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              className={current ? "phone-tab active" : "phone-tab"}
              aria-label={t(tab.labelKey)}
              aria-current={current ? "page" : undefined}
              onClick={() => {
                setMoreOpen(false);
                runAction(() => setActiveTab(tab.id));
              }}
            >
              {TAB_ICONS[tab.id]}
              <span>{t(tab.phoneLabelKey)}</span>
            </button>
          );
        })}
        <button
          ref={moreButtonRef}
          type="button"
          className="phone-tab"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen(!moreOpen)}
        >
          {MORE_ICON}
          <span>{t("More")}</span>
        </button>
      </nav>
      {error && (
        <div className="phone-tabbar-error">
          <ErrorNotice error={error} language={language} />
        </div>
      )}
      <AnimatePresence>
        {moreOpen && (
          <motion.div
            key="more-scrim"
            className="phone-more-scrim"
            aria-hidden="true"
            onClick={closeMore}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: reducedMotion ? 0 : PHONE_RISE_SECONDS,
              ease: PHONE_RISE_EASE,
            }}
          />
        )}
        {moreOpen && (
          <motion.section
            key="more-sheet"
            ref={sheetRef}
            className="phone-more-sheet thin-scrollbar"
            role="dialog"
            aria-label={t("More")}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{
              duration: reducedMotion ? 0 : PHONE_RISE_SECONDS,
              ease: PHONE_RISE_EASE,
            }}
          >
            <header className="phone-more-head">
              <b>{t("More")}</b>
              <button
                ref={closeRef}
                className="pill-btn"
                type="button"
                onClick={closeMore}
              >
                {t("Close")}
              </button>
            </header>
            <div className="phone-more-row">
              <ProfileButton
                moreSheet
                onClosedEscape={closeMore}
                onPanelOpenChange={setProfileOpen}
              />
            </div>
            <div className="phone-more-secondary">
              <div className="phone-more-secondary-inner">
                <div className="phone-more-row phone-more-utilities">
                  <LanguageSwitch />
                  <div className="phone-more-links">
                    <a
                      className="phone-more-docs phone-more-github"
                      href={repositoryUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {GITHUB_MARK}
                      {t("GitHub")}
                    </a>
                    <a
                      className="phone-more-docs"
                      href={PAGE_PATH.feedback}
                      onClick={(event) => {
                        event.preventDefault();
                        closeMore();
                        openFeedback();
                      }}
                    >
                      {t("Feedback")}
                    </a>
                    <a
                      className="phone-more-docs"
                      href={PAGE_PATH.docs}
                      onClick={(event) => {
                        event.preventDefault();
                        closeMore();
                        openDocs();
                      }}
                    >
                      {t("Docs")}
                    </a>
                  </div>
                </div>
                <AppFooter measures={false} />
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}
