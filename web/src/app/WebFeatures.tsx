/** Bootstrap provider of the site's served feature switches and display label for the shell. */
import { useEffect, useState, type ReactNode } from "react";
import { readWebFeatures } from "../api/features";
import type { WebFeatures as WebFeaturesReport } from "../api/types";
import { ErrorNotice } from "../shared/ErrorNotice";
import { useWording } from "../shared/useWording";
import { DiscoveryCacheProvider } from "./DiscoveryCacheProvider";
import { ReadCacheProvider } from "./ReadCacheProvider";
import { WebFeaturesContext } from "./webFeaturesContext";

type Loaded =
  | { status: "pending" }
  | { status: "failed"; error: Error }
  | { status: "ready"; features: WebFeaturesReport };

/** Load served feature switches and the display label, set the page title and provide them to the application shell. */
export function WebFeatures({
  servedPage = null,
  children,
}: {
  /** The server's docs page, which stays on screen until the features are read. */
  servedPage?: ReactNode;
  children: ReactNode;
}) {
  const { language, t } = useWording();
  const [loaded, setLoaded] = useState<Loaded>({ status: "pending" });
  useEffect(() => {
    const controller = new AbortController();
    readWebFeatures(controller.signal).then(
      (features) => {
        if (!controller.signal.aborted) {
          document.title = `course-explorer/${features.display_label}`;
          setLoaded({ status: "ready", features });
        }
      },
      (caught: unknown) => {
        if (!controller.signal.aborted)
          setLoaded({
            status: "failed",
            error: caught instanceof Error ? caught : new Error(String(caught)),
          });
      },
    );
    return () => controller.abort();
  }, []);
  if (loaded.status === "pending")
    return (
      servedPage ?? (
        <p className="features-loading" role="status">
          {t("Loading site features")}
        </p>
      )
    );
  if (loaded.status === "failed")
    return <ErrorNotice error={loaded.error} language={language} />;
  return (
    <WebFeaturesContext.Provider value={loaded.features}>
      <ReadCacheProvider datasetIdentity={loaded.features.dataset_identity}>
        <DiscoveryCacheProvider
          datasetIdentity={loaded.features.dataset_identity}
        >
          {children}
        </DiscoveryCacheProvider>
      </ReadCacheProvider>
    </WebFeaturesContext.Provider>
  );
}
