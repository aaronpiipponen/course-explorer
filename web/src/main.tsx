/**
 * Browser bootstrap: one store, one lifetime storage handler, the site feature bootstrap and a
 * recovery screen for saved data that cannot be read.
 */
import { createRoot } from "react-dom/client";
import { StoreContext } from "./state/context";
import {
  BROWSER_STORAGE_KEY,
  createBrowserStore,
  exportSavedBrowserData,
  resetBrowserStore,
  type BrowserStore,
} from "./state/store";
import { readWebFeatures } from "./api/features";
import { pageAt } from "./app/usePage";
import { App } from "./app/App";
import { DISCOVERY_CACHE_STORAGE_KEY } from "./app/discoveryCache";
import { WebFeatures } from "./app/WebFeatures";
import { StorageRecovery } from "./features/profiles/StorageRecovery";
import { downloadBrowserFile } from "./features/profiles/files";

// The App dependency graph evaluates phone-sheet.css, graph.css and prerequisites.css before this
// list, which repeats the two prerequisite files and ends with mobile-scale.css.
import "./styles/theme.css";
import "./shared/scrollbar.css";
import "./app/shell.css";
import "./shared/course/course.css";
import "./shared/course/course-lookup.css";
import "./shared/button.css";
import "./shared/toggle-chip.css";
import "./shared/dialog.css";
import "./shared/help.css";
import "./features/compare/compare.css";
import "./shared/activity-switch.css";
import "./shared/assumed-note.css";
import "./shared/disclosure.css";
import "./shared/picker-overlay.css";
import "./shared/module/module.css";
import "./shared/course/tile.css";
import "./shared/course/list-row.css";
import "./features/search/search.css";
import "./features/docs/docs.css";
import "./features/prerequisites/prerequisites.css";
import "./features/prerequisites/graph/graph.css";
import "./features/prerequisites/route/route.css";
import "./features/structure/structure.css";
import "./features/discover/discover.css";
import "./features/profiles/profiles.css";
import "./features/imports/imports.css";
import "./styles/mobile-scale.css";

const rootElement = document.getElementById("root")!;
// The server's docs page, drawn again until the interactive documentation takes its place.
const servedPage =
  pageAt(location.pathname) === "docs" && rootElement.innerHTML !== "" ? (
    <div dangerouslySetInnerHTML={{ __html: rootElement.innerHTML }} />
  ) : null;
const root = createRoot(rootElement);
// The live store, or null while the recovery screen is shown.
let activeStore: BrowserStore | null = null;

function asError(caught: unknown): Error {
  return caught instanceof Error ? caught : new Error(String(caught));
}

function renderStore(store: BrowserStore): void {
  root.render(
    <StoreContext.Provider value={store}>
      <WebFeatures servedPage={servedPage}>
        <App servedPage={servedPage} />
      </WebFeatures>
    </StoreContext.Provider>,
  );
}

function showRecovery(error: Error): void {
  activeStore = null;
  // The export reads the site key through the feature report when it runs. A failed read shows its
  // error and downloads nothing.
  root.render(
    <StorageRecovery
      error={error}
      onExport={async () => {
        const site = (await readWebFeatures()).instance_key;
        downloadBrowserFile(exportSavedBrowserData(window.localStorage, site));
      }}
      onReset={() => {
        window.localStorage.removeItem(DISCOVERY_CACHE_STORAGE_KEY);
        activeStore = resetBrowserStore(window.localStorage);
        renderStore(activeStore);
      }}
    />,
  );
}

function mountStore(): void {
  try {
    const store = createBrowserStore(window.localStorage);
    activeStore = store;
    renderStore(store);
  } catch (caught) {
    showRecovery(asError(caught));
  }
}

window.addEventListener("storage", (event) => {
  if (event.storageArea !== window.localStorage) return;
  if (event.key !== BROWSER_STORAGE_KEY && event.key !== null) return;
  if (!activeStore) {
    // Another tab's valid write is a chance to leave the recovery screen.
    mountStore();
    return;
  }
  try {
    activeStore.refreshFromStorage();
  } catch (caught) {
    showRecovery(asError(caught));
  }
});

mountStore();
