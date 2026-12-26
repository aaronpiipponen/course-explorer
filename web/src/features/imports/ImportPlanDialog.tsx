/**
 * The one study-plan import dialog: the profile name, the plan's programmes and every item the
 * import left out or is waiting on.
 *
 * The dialog owns the name field and the overwrite decision. The profile and whole-state
 * confirmations stay in the profile transfer surface.
 */
import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { availableProfileName } from "../../state/store";
import type { Profile } from "../../state/types";
import { Dialog } from "../../shared/Dialog";
import { ErrorNotice } from "../../shared/ErrorNotice";
import { useWording } from "../../shared/useWording";
import { ProfileNotice } from "../profiles/ProfileNotice";
import { ImportIssueItem, itemLabel } from "./ImportNotice";
import type { ImportIssue, ImportedPlan } from "./plan";

/**
 * Render the import dialog for the resolved plan of `request`, which stays mounted while absent.
 *
 * The last request stays in the dialog while it closes, and a new request starts with the next free
 * New profile name as its placeholder.
 */
export function ImportPlanDialog({
  request,
  profiles,
  confirmError,
  onImport,
  onCancel,
}: {
  request: { plan: ImportedPlan; issues: readonly ImportIssue[] } | null;
  profiles: Record<string, Profile>;
  confirmError: Error | null;
  onImport(name: string, existingProfileId: string | null): void;
  onCancel(): void;
}) {
  const { t } = useWording();
  const defaultName =
    request === null
      ? ""
      : availableProfileName(
          t("New profile"),
          new Set(Object.values(profiles).map((profile) => profile.name)),
        );
  const [shown, setShown] = useState(request);
  const [name, setName] = useState("");
  if (request !== null && shown !== request) {
    setShown(request);
    setName("");
  }
  if (shown === null) return null;
  return (
    <ImportPlanContent
      plan={shown.plan}
      issues={shown.issues}
      open={request !== null}
      defaultName={defaultName}
      name={name}
      onNameChange={setName}
      profiles={profiles}
      confirmError={confirmError}
      onImport={onImport}
      onCancel={onCancel}
    />
  );
}

/** The dialog body for one resolved plan, with its profile name field and import action. */
function ImportPlanContent({
  plan,
  issues,
  open,
  defaultName,
  name,
  onNameChange,
  profiles,
  confirmError,
  onImport,
  onCancel,
}: {
  plan: ImportedPlan;
  issues: readonly ImportIssue[];
  open: boolean;
  defaultName: string;
  name: string;
  onNameChange(name: string): void;
  profiles: Record<string, Profile>;
  confirmError: Error | null;
  onImport(name: string, existingProfileId: string | null): void;
  onCancel(): void;
}) {
  const { language, t } = useWording();
  const trimmed = name.trim();
  const effectiveName = trimmed || defaultName;
  const existingProfileId =
    Object.entries(profiles).find(
      ([, profile]) => profile.name === effectiveName,
    )?.[0] ?? null;
  const overwrite = existingProfileId !== null;
  const waiting = issues.filter(
    (issue) => issue.reason === "version_choice_pending",
  );
  const omitted = issues.filter(
    (issue) => issue.reason !== "version_choice_pending",
  );
  return (
    <Dialog
      open={open}
      title={t("Import study plan")}
      dismissLabel={t("Cancel")}
      actions={[
        {
          label: overwrite ? t("Overwrite") : t("Import"),
          value: "import",
          tone: "primary",
          disabled: effectiveName === "",
        },
      ]}
      onDismiss={onCancel}
      onChoose={() => onImport(effectiveName, existingProfileId)}
    >
      <label htmlFor="plan-profile-name">{t("Profile name")}</label>
      <input
        id="plan-profile-name"
        className="profile-rename-input"
        value={name}
        placeholder={defaultName}
        autoComplete="off"
        autoFocus
        onChange={(event) => onNameChange(event.target.value)}
      />
      <p>
        {overwrite
          ? t(
              "This replaces the saved data of the profile “{name}” with these programmes: {names}.",
              {
                name: effectiveName,
                names: plan.programmes
                  .map((programme) => programme.name)
                  .join(", "),
              },
            )
          : t("This creates a new profile with these programmes: {names}.", {
              names: plan.programmes
                .map((programme) => programme.name)
                .join(", "),
            })}
      </p>
      {waiting.length > 0 && (
        <ul className="import-omitted thin-scrollbar">
          {waiting.map((issue, index) => (
            <li key={`waiting:${issue.code ?? ""}:${issue.name}:${index}`}>
              <ImportIssueItem label={itemLabel(issue)} reason={issue.reason} />
            </li>
          ))}
        </ul>
      )}
      {omitted.length > 0 && (
        <>
          <p>{t("Left out of the import:")}</p>
          <ul className="import-omitted thin-scrollbar">
            {omitted.map((issue, index) => (
              <li key={`${issue.code ?? ""}:${issue.name}:${index}`}>
                <ImportIssueItem label={itemLabel(issue)} reason={issue.reason}>
                  {issue.candidates && issue.candidates.length > 0 && (
                    <div>
                      <p>{t("Matching official items:")}</p>
                      <ul>
                        {issue.candidates.map((candidate) => (
                          <li key={candidate.groupId}>
                            {candidate.code ? `${candidate.code} ` : ""}
                            {candidate.name} ({candidate.groupId})
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </ImportIssueItem>
              </li>
            ))}
          </ul>
        </>
      )}
      <AnimatePresence initial={false}>
        {overwrite && (
          <ProfileNotice key="profile-existing-name">
            <ErrorNotice
              error={new Error("A profile with that name already exists")}
              language={language}
            />
          </ProfileNotice>
        )}
        {confirmError && (
          <ProfileNotice key="profile-confirm-error">
            <ErrorNotice error={confirmError} language={language} />
          </ProfileNotice>
        )}
      </AnimatePresence>
    </Dialog>
  );
}
