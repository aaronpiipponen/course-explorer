/**
 * Profile, whole-state and study-plan transfer inside the profile menu.
 *
 * The picker and the drop area share one read through the site's configured import formats. A
 * whole-state file waits in its own confirmation, a plan file resolves its official identities
 * before the generic plan dialog asks for a profile name, and a profile file waits in the profile
 * import confirmation a plan link and a plan code also use. The profile menu groups the import
 * area with its scan and script controls, and the share and export actions with the general
 * profile help. The component also renders its import area alone, with its own heading and the
 * same export list, for the empty structure tab.
 */
import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { AnimatePresence } from "framer-motion";
import type { BrowserImport } from "../../state/types";
import type { BrowserStore } from "../../state/store";
import { useCurrentProfile } from "../../state/useCurrentProfile";
import { useReadCache } from "../../app/useReadCache";
import { useWebFeatures } from "../../app/useWebFeatures";
import { PAGE_PATH } from "../../app/usePage";
import {
  formatsForStudyPlan,
  readImportFile,
  scriptForStudyPlan,
} from "../imports/formats";
import { resolveExtractedPlan } from "../imports/resolve";
import {
  prepareImportedProfile,
  type ImportIssue,
  type ImportedPlan,
} from "../imports/plan";
import { ImportPlanDialog } from "../imports/ImportPlanDialog";
import { Dialog } from "../../shared/Dialog";
import { Disclosure } from "../../shared/Disclosure";
import { ErrorNotice } from "../../shared/ErrorNotice";
import { HelpLink, HelpTip, type HelpSection } from "../../shared/HelpTip";
import { useAction } from "../../shared/useAction";
import { useWording } from "../../shared/useWording";
import { uiText } from "../../shared/wording";
import { downloadBrowserFile } from "./files";
import { copyTextToClipboard } from "./copyText";
import { ProfileImportDialog } from "./ProfileImportDialog";
import { ShowCodeDialog } from "./ShowCodeDialog";
import { usePlanLink } from "./usePlanLink";
import { PROFILE_NOTICE_MS, ProfileNotice } from "./ProfileNotice";

function asError(caught: unknown): Error {
  return caught instanceof Error ? caught : new Error(String(caught));
}

/** One resolved plan waiting in this component: the plan and its transient issues. */
type PendingPlan = {
  kind: "plan";
  plan: ImportedPlan;
  issues: readonly ImportIssue[];
};

/** Render the profile export, import, configured format and script controls. */
export function ProfileTransfer({
  store,
  importOnly = false,
}: {
  store: BrowserStore;
  /** Render the empty Structure import area with its own heading and the same export list. */
  importOnly?: boolean;
}) {
  const { profile, profiles } = useCurrentProfile();
  const { language, t } = useWording();
  const cache = useReadCache();
  const { instance_key, study_plan_script, study_plan_formats } =
    useWebFeatures();
  const formats = formatsForStudyPlan(study_plan_formats);
  const script = scriptForStudyPlan(study_plan_script);
  const pageFormat = formats.find((format) =>
    format.suffixes.includes(".html"),
  );
  const otherFormats = formats.filter((format) => format !== pageFormat);
  const planLink = usePlanLink(profile, !importOnly);
  const { runAction, error: exportError } = useAction();
  const [exportOpen, setExportOpen] = useState(false);
  const [showing, setShowing] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<"script" | "link" | null>(null);
  const [copyError, setCopyError] = useState<Error | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyButton = useRef<HTMLButtonElement>(null);
  const linkButton = useRef<HTMLButtonElement>(null);
  const [fileError, setFileError] = useState<Error | null>(null);
  const [confirmError, setConfirmError] = useState<Error | null>(null);
  // The profile panel and the empty Structure area can be mounted together, so each export list
  // keeps its own element id.
  const exportListId = importOnly
    ? "structure-profile-export-list"
    : "profile-export-list";
  const [pendingImport, setPendingImport] = useState<
    BrowserImport | PendingPlan | null
  >(null);
  const pendingProfile =
    pendingImport !== null &&
    "type" in pendingImport &&
    pendingImport.type === "course-explorer/profile/4"
      ? pendingImport.profile
      : null;
  const [reading, setReading] = useState(false);
  const operation = useRef<AbortController | null>(null);
  const importDisabled = reading || pendingImport !== null;

  // A pending notice timer and a running file read never outlive the panel.
  useEffect(() => {
    return () => {
      operation.current?.abort();
      if (copyTimer.current !== null) clearTimeout(copyTimer.current);
    };
  }, []);

  const cancel = () => {
    setPendingImport(null);
    setConfirmError(null);
  };

  const acceptFile = async (file: File) => {
    const controller = new AbortController();
    operation.current = controller;
    setReading(true);
    setFileError(null);
    try {
      const result = await readImportFile(
        file,
        formats,
        controller.signal,
        instance_key,
      );
      if (controller.signal.aborted) return;
      if ("programmes" in result || "rows" in result) {
        const resolved = await resolveExtractedPlan(
          result,
          cache,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setConfirmError(null);
        setPendingImport({
          kind: "plan",
          plan: resolved.plan,
          issues: resolved.issues,
        });
        return;
      }
      setConfirmError(null);
      setPendingImport(result);
    } catch (caught) {
      if (controller.signal.aborted) return;
      setFileError(asError(caught));
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setReading(false);
    }
  };

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // An emptied value lets the same file be picked again.
    event.target.value = "";
    if (file) void acceptFile(file);
  };

  const drop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    if (importDisabled) return;
    const files = event.dataTransfer.files;
    if (files.length !== 1) {
      setFileError(new Error("Choose one file"));
      return;
    }
    void acceptFile(files[0]);
  };

  /**
   * Report one copy result in the shared notice: a successful copy restarts the notice lifetime,
   * and a refused one shows the failure of that copy beside the row.
   */
  const reportCopy = (copied: boolean, status: "script" | "link") => {
    setCopyStatus(copied ? status : null);
    setCopyError(
      copied
        ? null
        : new Error(
            status === "script"
              ? "Could not copy import script"
              : "Could not copy link",
          ),
    );
    if (copyTimer.current !== null) clearTimeout(copyTimer.current);
    copyTimer.current = copied
      ? setTimeout(() => setCopyStatus(null), PROFILE_NOTICE_MS)
      : null;
  };

  /**
   * Copy the committed script during the click, because the plain HTTP origin has no clipboard
   * API.
   */
  const copySnippet = () => {
    if (!script) return;
    reportCopy(
      copyTextToClipboard(
        script.text,
        copyButton.current?.parentElement ?? document.body,
      ),
      "script",
    );
  };

  /** Copy the prepared plan link during the click, through the same selection path. */
  const copyLink = () => {
    if (planLink.link === null) return;
    reportCopy(
      copyTextToClipboard(
        planLink.link,
        linkButton.current?.parentElement ?? document.body,
      ),
      "link",
    );
  };

  const confirm = () => {
    if (!pendingState) return;
    try {
      store.restoreState(pendingState.state);
      window.location.reload();
    } catch (caught) {
      setConfirmError(asError(caught));
    }
  };

  const importPlan = (name: string, existingProfileId: string | null) => {
    if (!pendingImport || !("kind" in pendingImport)) return;
    try {
      const target = prepareImportedProfile(pendingImport.plan, name, language);
      if (existingProfileId !== null)
        store.overwriteProfile(
          existingProfileId,
          target.state,
          (messageLanguage) =>
            uiText(messageLanguage, "Import into {name}", { name }),
        );
      else store.importProfile(target);
    } catch (caught) {
      setConfirmError(asError(caught));
      return;
    }
    cancel();
  };

  const pendingPlan =
    pendingImport !== null && "kind" in pendingImport ? pendingImport : null;
  const pendingState =
    pendingImport !== null &&
    "type" in pendingImport &&
    pendingImport.type === "course-explorer/state/4"
      ? pendingImport
      : null;

  const help: readonly HelpSection[] = [
    {
      heading: (
        <HelpLink href="/docs/guide-profiles#the-profile-control">
          {t("Profiles")}
        </HelpLink>
      ),
      body: t(
        "A profile holds your language, selected and completed courses, and tab settings in this browser. New profile creates an empty profile, and Save a copy makes a copy of the open profile. Switching profiles leaves the open tab in place. Export a file to move your plan to another browser or device.",
      ),
    },
    {
      heading: (
        <HelpLink href="/docs/guide-profiles#importing-a-file">
          {t("Import")}
        </HelpLink>
      ),
      body: (
        <>
          {pageFormat
            ? t(pageFormat.help)
            : t(
                "Choose or drop one file. A profile file creates a separate profile after confirmation, or overwrites the profile that already has its name. All saved data replaces every profile in this browser after confirmation. A plan file asks for a profile name, then places its choices and completions when Structure of studies loads its programmes. Cancel leaves saved data unchanged.",
              )}
          <br />
          <br />
          {t("Import documentation")}:{" "}
          {pageFormat && (
            <>
              <HelpLink href={pageFormat.guide}>{t(pageFormat.label)}</HelpLink>
              {" · "}
            </>
          )}
          <HelpLink href="/docs/guide-profiles#importing-a-file">
            {t("JSON profile export / All saved data")}
          </HelpLink>
          {otherFormats.map((format) => (
            <Fragment key={format.guide}>
              {" · "}
              <HelpLink href={format.guide}>{t(format.label)}</HelpLink>
            </Fragment>
          ))}
        </>
      ),
    },
    {
      heading: (
        <HelpLink href="/docs/guide-profiles#exporting-a-profile-or-the-saved-data">
          {t("Export")}
        </HelpLink>
      ),
      body: t(
        "Open Export and select a profile to download it as a .json file. All saved data downloads every profile and setting together. Exporting changes no profile.",
      ),
    },
    {
      heading: (
        <HelpLink href="/docs/guide-profiles#moving-a-profile-as-a-link">
          {t("Copy link")}
        </HelpLink>
      ),
      body: t(
        "Copy link copies a link that holds the open profile. Opening it in another browser asks before it imports. The plan sits in the part of the address after #, which the browser never sends to this site, and anyone who has the link can read it.",
      ),
    },
    {
      heading: (
        <HelpLink href="/docs/guide-profiles#moving-a-profile-with-a-flashing-code">
          {t("Show code")}
        </HelpLink>
      ),
      body: t(
        "Show code shows the open profile as a code that repeats until the other device has read every piece. Anyone who can see the code can read the plan.",
      ),
    },
    {
      heading: (
        <HelpLink href="/docs/guide-profiles#moving-a-profile-with-a-flashing-code">
          {t("Scan code")}
        </HelpLink>
      ),
      body: t(
        "Scan code opens the scanner, which reads the pieces through the camera and asks before it imports. The camera frames stay in this browser and never reach this site.",
      ),
    },
  ];
  const fileLabels = [
    t("a JSON profile export"),
    ...formats.map((format) => t(format.label)),
  ];
  const files =
    fileLabels.length === 1
      ? fileLabels[0]
      : `${fileLabels.slice(0, -1).join(", ")} ${t("or")} ${
          fileLabels[fileLabels.length - 1]
        }`;
  const accept = [
    ...new Set([".json", ...formats.flatMap((f) => f.suffixes)]),
  ].join(",");

  const dropArea = (
    <label
      className="profile-drop"
      onDrop={drop}
      onDragOver={(event) => event.preventDefault()}
    >
      <span className="profile-drop-text">
        <span className="profile-choose">{t("Choose file")}</span>{" "}
        <span className="profile-drop-note">
          {t("or drop {files}", { files })}
        </span>
      </span>
      <input
        className="profile-file"
        type="file"
        accept={accept}
        aria-label={t("Import")}
        disabled={importDisabled}
        onChange={pick}
      />
    </label>
  );
  const importErrors = (
    <>
      {exportError && <ErrorNotice error={exportError} language={language} />}
      {fileError && <ErrorNotice error={fileError} language={language} />}
      {planLink.error && (
        <ErrorNotice error={planLink.error} language={language} />
      )}
    </>
  );
  const importHeading = (
    <h3 className="profile-transfer-heading">{t("Import")}</h3>
  );
  const copyScriptButton = script ? (
    <button
      className="profile-transfer-toggle"
      type="button"
      ref={copyButton}
      onClick={copySnippet}
    >
      {t("Copy import script")}
    </button>
  ) : null;
  const exportButton = (
    <button
      className="profile-transfer-toggle"
      type="button"
      aria-expanded={exportOpen}
      aria-controls={exportListId}
      onClick={() => setExportOpen((open) => !open)}
    >
      {t("Export")}
    </button>
  );
  return (
    <div className="profile-transfer">
      {importOnly ? (
        <>
          {importHeading}
          {dropArea}
          {importErrors}
          <div className="profile-transfer-actions profile-transfer-actions-import">
            {copyScriptButton}
            {exportButton}
          </div>
        </>
      ) : (
        <>
          <section className="profile-transfer-group">
            {importHeading}
            {dropArea}
            {importErrors}
            <div className="profile-transfer-group-actions">
              <button
                className="profile-transfer-toggle"
                type="button"
                onClick={() => window.location.assign(PAGE_PATH.scan)}
              >
                {t("Scan code")}
              </button>
              {copyScriptButton}
            </div>
          </section>
          <section className="profile-transfer-group">
            <h3 className="profile-transfer-heading">
              {t("Share and export")}
            </h3>
            <div className="profile-transfer-group-actions profile-transfer-share-row">
              <button
                className="profile-transfer-toggle"
                type="button"
                ref={linkButton}
                disabled={planLink.link === null}
                onClick={copyLink}
              >
                {t("Copy link")}
              </button>
              <button
                className="profile-transfer-toggle"
                type="button"
                disabled={planLink.payload === null}
                onClick={() => setShowing(planLink.payload)}
              >
                {t("Show code")}
              </button>
              {exportButton}
              <HelpTip
                title={t("Profiles")}
                explain="Explain profiles"
                sections={help}
              />
            </div>
          </section>
        </>
      )}
      <AnimatePresence initial={false}>
        {copyStatus && (
          <ProfileNotice key="profile-copy-status">
            <p className="error-notice profile-copy-notice" role="status">
              {copyStatus === "script"
                ? t("Import script copied")
                : t(
                    "Link copied. It holds your whole plan, and anyone who has the link can read it.",
                  )}
            </p>
          </ProfileNotice>
        )}
      </AnimatePresence>
      {copyError && <ErrorNotice error={copyError} language={language} />}
      <Disclosure open={exportOpen}>
        <div className="profile-export" id={exportListId}>
          <p className="profile-export-hint">
            {t("Select which file to export")}
          </p>
          {Object.entries(profiles).map(([id, profile]) => (
            <button
              className="profile-export-item"
              key={id}
              type="button"
              onClick={() =>
                runAction(() =>
                  downloadBrowserFile(store.exportProfile(id, instance_key)),
                )
              }
            >
              {profile.name}
            </button>
          ))}
          <button
            className="profile-export-item"
            type="button"
            onClick={() =>
              runAction(() =>
                downloadBrowserFile(store.exportState(instance_key)),
              )
            }
          >
            {t("All saved data")}
          </button>
        </div>
      </Disclosure>
      <Dialog
        open={pendingState !== null}
        title={t("Replace all saved data?")}
        description={t(
          "This replaces every profile in this browser with the imported saved data.",
        )}
        dismissLabel={t("Cancel")}
        actions={[{ label: t("Replace"), value: "replace", tone: "primary" }]}
        onDismiss={cancel}
        onChoose={confirm}
      >
        <AnimatePresence initial={false}>
          {confirmError && (
            <ProfileNotice key="profile-confirm-error">
              <ErrorNotice error={confirmError} language={language} />
            </ProfileNotice>
          )}
        </AnimatePresence>
      </Dialog>
      <ProfileImportDialog profile={pendingProfile} onClose={cancel} />
      <ShowCodeDialog payload={showing} onClose={() => setShowing(null)} />
      <ImportPlanDialog
        request={pendingPlan}
        profiles={profiles}
        confirmError={confirmError}
        onImport={importPlan}
        onCancel={cancel}
      />
    </div>
  );
}
