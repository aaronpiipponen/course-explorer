/** App, docs, feedback and scanner composition under the provider and persistent store. */
import { useLayoutEffect, type ReactNode } from "react";
import { TopBar } from "./TopBar";
import { PhoneTabBar } from "./PhoneTabBar";
import { TabCarousel } from "./TabCarousel";
import { AppFooter } from "./AppFooter";
import { FeedbackPage } from "../features/feedback/FeedbackPage";
import { ScanPage } from "../features/scan/ScanPage";
import { DOCS_REPOSITORY_URL } from "../features/docs/repository";
import { PAGE_PATH, usePage } from "./usePage";
import { useCurrentProfileId } from "../state/useCurrentProfile";
import { NoticeProvider } from "../shared/NoticeProvider";
import { useWording } from "../shared/useWording";
import { UndoShortcut } from "./UndoShortcut";
import { PlanLinkImport } from "../features/profiles/PlanLinkImport";
import { CourseHoldersRebuild } from "../features/structure/CourseHoldersRebuild";
import { DocsSurface } from "./DocsSurface";

/** Render the application shell, the documentation surface, the feedback page or the scanner page. */
export function App({ servedPage = null }: { servedPage?: ReactNode }) {
  const { page, entranceKey, navigate } = usePage();
  const currentProfileId = useCurrentProfileId();
  const { language } = useWording();
  // The English wiki keeps its own document language. The app, feedback and scanner paths
  // follow the profile language.
  useLayoutEffect(() => {
    document.documentElement.lang = page === "docs" ? "en" : language;
  }, [page, language]);
  if (page === "docs")
    return (
      <DocsSurface
        servedPage={servedPage}
        returnToApp={() => navigate("app")}
      />
    );
  if (page === "feedback")
    return <FeedbackPage returnToApp={() => navigate("app")} />;
  if (page === "scan") return <ScanPage returnToApp={() => navigate("app")} />;
  return (
    <NoticeProvider key={currentProfileId}>
      <PlanLinkImport />
      <CourseHoldersRebuild />
      <div key={entranceKey} className="app-shell">
        <TopBar
          repositoryUrl={DOCS_REPOSITORY_URL}
          openDocs={() => window.location.assign(PAGE_PATH.docs)}
          openFeedback={() => navigate("feedback")}
        />
        <TabCarousel key={currentProfileId} />
        <UndoShortcut />
        <PhoneTabBar
          repositoryUrl={DOCS_REPOSITORY_URL}
          openDocs={() => window.location.assign(PAGE_PATH.docs)}
          openFeedback={() => navigate("feedback")}
        />
        <AppFooter />
      </div>
    </NoticeProvider>
  );
}
