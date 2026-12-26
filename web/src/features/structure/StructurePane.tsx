/** Ordered programme composition of the tree, picker, confirmations and drawer. */
import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, useIsPresent } from "framer-motion";
import type { CatalogueModule, ModuleSummary } from "../../api/types";
import { useProfileSelector } from "../../state/useProfileSelector";
import { ErrorNotice } from "../../shared/ErrorNotice";
import { PickerOverlay } from "../../shared/PickerOverlay";
import { useWording } from "../../shared/useWording";
import { uiText } from "../../shared/wording";
import { ModuleLookupBox } from "./ModuleLookupBox";
import { type ProgrammeMovePreview } from "./useProgrammeActions";
import { AddProgrammeRow } from "./AddProgrammeRow";
import { ModuleRemoveDialog } from "./ModuleRemoveDialog";
import { ProgrammeConfirmDialog } from "./ProgrammeConfirmDialog";
import { StructureDrawer } from "./StructureDrawer";
import { StructureNodeRow } from "./StructureNodeRow";
import { StructureCard } from "./StructureCard";
import { ModuleVersionPicker } from "./ModuleVersionPicker";
import {
  displayedHolders,
  displayContents,
  holderCourses,
  unplacedTarget,
} from "./display";
import {
  COURSE_DRAG_LIFT_SCALE,
  COURSE_DRAG_LIFT_Y,
  useCourseDrag,
} from "./useCourseDrag";
import { moduleName } from "./presentation";
import {
  VERSION_CONFLICT,
  applyStructure,
  type ProgrammeOperation,
} from "./actions";
import { programmeKey, type ResolvedNode } from "./model";
import {
  CourseMoveConfirmDialog,
  type CourseMoveAnswer,
} from "./CourseMoveConfirmDialog";
import type { PulledCourse, PulledModule } from "./edits";
import { scopeHoldsCompletion } from "./edits";
import { useAction } from "../../shared/useAction";
import { useStructureSession } from "./useStructureSession";
import { useNotice } from "../../shared/useNotice";
import { useUndo } from "../../shared/useUndo";
import { usePhoneTabsOnClose } from "../../shared/usePhoneTabsOnClose";
import { HelpLink, HelpTip, type HelpSection } from "../../shared/HelpTip";
import { useDrawerRowAnchor } from "./useDrawerRowAnchor";
import { ImportNotice } from "../imports/ImportNotice";
import { useImportHelp } from "../imports/useImportHelp";
import { forgetUnplacedReveal, settleUnplacedReveal } from "./reveal";
import { ProfileTransfer } from "../profiles/ProfileTransfer";
import { placePendingImport } from "../imports/placement";
import { pendingImportBlocked, type ImportIssue } from "../imports/plan";
import type { DisplayLanguage } from "../../state/types";

type PickerMode = { kind: "add" } | { kind: "replace"; groupId: string };

type PendingConfirmation = {
  operation: "replace" | "reset" | "delete";
  groupId: string;
  replacementGroupId: string | null;
  /** The exact selections the replacement's reports were read under. */
  moduleVersions: Readonly<Record<string, string>> | null;
  /** The courses the replacement programme pulls out of the nodes they are in. */
  moves: readonly PulledCourse[];
  /** The highest-level official modules the replacement pulls with everything they hold. */
  moduleMoves: readonly PulledModule[];
  /** Localized node that displays the replacement programme, when a visible node does. */
  moduleFrom?: (language: DisplayLanguage) => string;
};

/** One pending pull question of a reset, with the completion choice its answer already made. */
type PendingResetPull = {
  groupId: string;
  removeCompletedCourses: boolean;
  holder: ModuleSummary;
  moves: readonly PulledCourse[];
  moduleMoves: readonly PulledModule[];
};

/** Render the Structure of studies tree, picker, confirmations and drawer. */
export function StructurePane() {
  const notice = useNotice();
  const undo = useUndo();
  const session = useStructureSession({
    notify: (text, undoable) =>
      undoable ? undo.show(text) : notice.show(text),
  });
  const {
    store,
    programmeGroupIds,
    moduleVersions,
    selected,
    pendingPlanImport,
    edits,
    pending,
    placed,
    contentSelectionKey,
    moveConfirm,
    moveOpener,
    programmes,
    contentLoading,
    contentError,
    setResolutionError,
    completeInput,
    chosenProjection,
    base,
    selectionRequiredGroups,
    versionSelectionRequired,
    resolvedIndex,
    freeCourses,
    editor,
  } = session;
  const { choices, coursePlacements, modulePlacements } = edits;
  const { value: courseOrder } = useProfileSelector(
    (state) => state.structure.courseOrder,
  );
  const { value: completedCourseIds } = useProfileSelector(
    (state) => state.completedCourseIds,
  );
  // A restored profile can hold a waiting plan beside saved edits, which placement leaves alone.
  const { value: importBlocked } = useProfileSelector((state) =>
    pendingImportBlocked(state),
  );
  const { language, t, tn } = useWording();
  // The empty tab's import area has no help control of its own. Its sections join the tree help
  // only while that area is visible.
  const importHelp = useImportHelp();
  const [picker, setPicker] = useState<PickerMode | null>(null);
  const [confirmation, setConfirmation] = useState<PendingConfirmation | null>(
    null,
  );
  const [resetPull, setResetPull] = useState<PendingResetPull | null>(null);
  // The surface the last operation started from, so each surface shows only its own failure.
  const [attempt, setAttempt] = useState<"picker" | "confirm" | "reset" | null>(
    null,
  );
  const addRowHost = useRef<HTMLDivElement>(null);
  const treeRef = useRef<HTMLDivElement>(null);
  const confirmationOpener = useRef<HTMLElement | null>(null);
  const pickerOpener = useRef<HTMLElement | null>(null);
  const [importIssues, setImportIssues] = useState<
    readonly ImportIssue[] | null
  >(null);
  // A notice that links Unplaced studies can arrive before the tree or its content, so the
  // request waits here until the row exists.
  useEffect(() => {
    if (contentLoading || contentError) return;
    settleUnplacedReveal(treeRef.current);
  }, [contentLoading, contentError]);
  useEffect(() => () => forgetUnplacedReveal(), []);
  /**
   * Place one pending study plan in a single write once its ordinary reads have settled, no
   * required root or nested group needs an explicit version, and the profile holds no saved
   * structure edit beside the plan.
   *
   * The plan hierarchy is resolved from the callback's own state, so a language or completion
   * change another tab made while the reads waited is kept. A failure leaves the pending record
   * untouched and shows its error instead of retrying an unchanged read.
   */
  useEffect(() => {
    if (!pending) return;
    if (importBlocked) return;
    if (placed.loading || placed.error) return;
    if (versionSelectionRequired) return;
    const profileId = store.getSnapshot().currentProfileId;
    if (store.refreshFromStorage().currentProfileId !== profileId) return;
    let issues: readonly ImportIssue[] = [];
    let applied = false;
    try {
      applyStructure(store, (state) => {
        const result = placePendingImport(state, placed.content, {
          courseIds: placed.unavailableCourseIds,
          moduleIds: placed.unavailableModuleIds,
        });
        if (!result) return null;
        issues = result.issues;
        applied = true;
        return result.change;
      });
    } catch (caught) {
      setResolutionError(
        caught instanceof Error ? caught : new Error(String(caught)),
      );
      return;
    }
    if (!applied) return;
    setResolutionError(null);
    // A placement that left nothing out shows no notice at all.
    setImportIssues(issues.length > 0 ? issues : null);
  }, [
    pending,
    importBlocked,
    placed.loading,
    placed.error,
    placed.content,
    placed.unavailableCourseIds,
    placed.unavailableModuleIds,
    versionSelectionRequired,
    store,
  ]);
  // The displayed holders and their direct courses are read once for hit testing and for drawing,
  // with the saved rank applied after the free Unplaced summaries merge in.
  const dragHolders = useMemo(
    () =>
      displayedHolders(base).map((holder) => ({
        key: holder.key,
        courses: holderCourses(
          holder.node,
          holder.courses,
          freeCourses,
          courseOrder,
        ),
      })),
    [base, courseOrder, freeCourses],
  );
  const holderCourseMap = useMemo(
    () => new Map(dragHolders.map((holder) => [holder.key, holder.courses])),
    [dragHolders],
  );
  const dragInputKey = useMemo(
    () =>
      JSON.stringify([
        placed.datasetIdentity,
        contentSelectionKey,
        programmeGroupIds,
        choices,
        coursePlacements,
        modulePlacements,
        moduleVersions,
        courseOrder,
        selected,
        pendingPlanImport,
        selectionRequiredGroups,
        programmes.pending,
        editor.pendingModuleId,
      ]),
    [
      placed.datasetIdentity,
      contentSelectionKey,
      programmeGroupIds,
      choices,
      coursePlacements,
      modulePlacements,
      moduleVersions,
      courseOrder,
      selected,
      pendingPlanImport,
      selectionRequiredGroups,
      programmes.pending,
      editor.pendingModuleId,
    ],
  );
  const drag = useCourseDrag({
    treeRef,
    holders: dragHolders,
    enabled:
      completeInput !== null &&
      !contentLoading &&
      !contentError &&
      !pending &&
      !versionSelectionRequired &&
      programmes.pending === null &&
      editor.pendingModuleId === null,
    inputKey: dragInputKey,
    onDrop: editor.dropCourse,
  });
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const drawerOpener = useRef<HTMLElement | null>(null);
  // The last node the drawer showed under its own key, held across an unfinished projection.
  const lastDrawer = useRef<{ key: string; resolved: ResolvedNode } | null>(
    null,
  );
  const active = activeKey
    ? (resolvedIndex.byKey.get(activeKey) ?? null)
    : null;
  // A selection write restarts hydration, so the projection is briefly unfinished. A node a
  // complete projection no longer holds, for example one an action removed, closes its drawer.
  useEffect(() => {
    if (
      activeKey !== null &&
      chosenProjection !== null &&
      !resolvedIndex.byKey.has(activeKey)
    )
      setActiveKey(null);
  }, [activeKey, chosenProjection, resolvedIndex]);
  const drawerResolved =
    active?.node.kind === "unplaced"
      ? unplacedTarget(active, freeCourses)
      : active;
  if (activeKey && drawerResolved)
    lastDrawer.current = { key: activeKey, resolved: drawerResolved };
  const heldDrawer =
    activeKey && lastDrawer.current?.key === activeKey
      ? lastDrawer.current.resolved
      : null;
  const shownDrawerResolved = drawerResolved ?? heldDrawer;
  const programmeIdsByKey = useMemo(
    () => new Map(programmeGroupIds.map((id) => [programmeKey(id), id])),
    [programmeGroupIds],
  );
  const open = activeKey !== null;
  const captureDrawerAnchor = useDrawerRowAnchor(open, activeKey);
  // An exiting tab keeps its drawer state until AnimatePresence unmounts it, so the page-wide flag
  // that places the carousel's next arrow beside the drawer drops as soon as the pane stops being
  // present. The arrow then returns with the drawer instead of waiting beside an empty gap.
  const present = useIsPresent();
  const drawerRaised = open && present;
  usePhoneTabsOnClose(open);
  useEffect(() => {
    document.body.classList.toggle("structure-drawer-open", drawerRaised);
    return () => document.body.classList.remove("structure-drawer-open");
  }, [drawerRaised]);
  const openPicker = (mode: PickerMode) => {
    if (versionSelectionRequired) return;
    pickerOpener.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setPicker(mode);
    setAttempt(null);
  };
  /** Focus a connected opener, or the first Add programme button when it has left the document. */
  const focusOpener = (opener: HTMLElement | null) => {
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    else
      addRowHost.current
        ?.querySelector("button")
        ?.focus({ preventScroll: true });
  };
  const closePicker = (restoreFocus = true) => {
    const opener = pickerOpener.current;
    pickerOpener.current = null;
    setPicker(null);
    if (!restoreFocus) return;
    requestAnimationFrame(() => focusOpener(opener));
  };
  const { runAction: runPick, error: pickError } = useAction();
  const openConfirmation = (
    next: PendingConfirmation,
    opener: HTMLElement | null = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  ) => {
    confirmationOpener.current = opener;
    setConfirmation(next);
    setAttempt(null);
  };
  const selectVersion = (groupId: string, module: CatalogueModule) =>
    runPick(() => {
      // One picker selection owns its entry, and every other saved value stays untouched.
      store.recordStep(
        (messageLanguage) => uiText(messageLanguage, "Module version choice"),
        () =>
          store.updateCurrent((state) => ({
            ...state,
            structure: {
              ...state.structure,
              moduleVersions: {
                ...state.structure.moduleVersions,
                [groupId]: module.source_version_id,
              },
            },
          })),
      );
    });
  const pick = (module: CatalogueModule) =>
    runPick(() => {
      if (versionSelectionRequired) return;
      const groupId = module.group_id;
      if (picker?.kind === "replace") {
        // Choosing the programme already in that place keeps an equal version and writes nothing.
        if (groupId === picker.groupId) {
          const snapshot = store.getSnapshot();
          const current =
            snapshot.profiles[snapshot.currentProfileId].state.structure;
          const stored = current.moduleVersions[groupId];
          if (stored !== undefined) {
            if (stored === module.source_version_id) {
              closePicker();
              return;
            }
            throw new Error(VERSION_CONFLICT);
          }
          const report = placed.content.reports[groupId];
          // An equal hydrated version closes without installing a map entry, and missing content
          // raises `Programme is unavailable`.
          if (report === undefined) throw new Error("Programme is unavailable");
          if (report.root.module.source_version_id !== module.source_version_id)
            throw new Error(VERSION_CONFLICT);
          closePicker();
          return;
        }
        const target = picker.groupId;
        const opener = pickerOpener.current;
        closePicker(false);
        // The replacement reads its report first, so the confirmation can name every course it
        // pulls and the place that holds it.
        setAttempt("picker");
        void programmes
          .moves({
            kind: "replace",
            groupId: target,
            replacementGroupId: groupId,
            versionId: module.source_version_id,
          })
          .then((preview) => {
            if (!preview) {
              // The restore waits one frame so the closed picker has committed before focus moves.
              requestAnimationFrame(() => focusOpener(opener));
              return;
            }
            openConfirmation(
              {
                operation: "replace",
                groupId: target,
                replacementGroupId: groupId,
                moduleVersions: preview.moduleVersions,
                moves: preview.moves,
                moduleMoves: preview.moduleMoves,
                moduleFrom: preview.moduleFrom,
              },
              opener,
            );
          });
        return;
      }
      setAttempt("picker");
      void programmes
        .run({
          kind: "add",
          groupId,
          versionId: module.source_version_id,
        })
        .then((success) => {
          if (success) closePicker();
        });
    });
  const confirm = (removeCompletedCourses = false, pull = true) => {
    if (!confirmation || versionSelectionRequired) return;
    const operation: ProgrammeOperation | null =
      confirmation.operation === "replace"
        ? confirmation.replacementGroupId === null
          ? null
          : {
              kind: "replace",
              groupId: confirmation.groupId,
              replacementGroupId: confirmation.replacementGroupId,
              versionId: "",
            }
        : { kind: confirmation.operation, groupId: confirmation.groupId };
    if (!operation) return;
    if (operation.kind === "replace") {
      const versionId =
        confirmation.moduleVersions?.[operation.replacementGroupId];
      if (versionId === undefined) return;
      operation.versionId = versionId;
    }
    setAttempt("confirm");
    void programmes
      .run(
        operation,
        removeCompletedCourses,
        pull,
        confirmation.moduleVersions ?? undefined,
      )
      .then((success) => {
        if (!success) return;
        // A replaced or deleted programme leaves the tree, so its row trigger cannot hold focus.
        if (operation.kind !== "reset") confirmationOpener.current = null;
        setConfirmation(null);
      });
  };
  /** Ask about the courses one reset returns, then run it with the answered mode. */
  const askResetPull = (
    groupId: string,
    removeCompletedCourses: boolean,
    preview: ProgrammeMovePreview,
  ) => {
    setResetPull({
      groupId,
      removeCompletedCourses,
      holder: preview.holder,
      moves: preview.moves,
      moduleMoves: preview.moduleMoves,
    });
  };
  const answerResetPull = (answer: CourseMoveAnswer) => {
    if (versionSelectionRequired) return;
    const pending = resetPull;
    if (!pending) return;
    if (answer === false) {
      setResetPull(null);
      return;
    }
    setAttempt("confirm");
    void programmes
      .run(
        { kind: "reset", groupId: pending.groupId },
        pending.removeCompletedCourses,
        answer !== "keep",
      )
      .then((success) => {
        if (success) setResetPull(null);
      });
  };
  /**
   * Open the confirmation of one programme reset.
   *
   * The reset always asks. A scope that holds a completion asks first, and one that holds none asks
   * through the pull question alone when the reset returns courses to it. A pull list that cannot
   * be read reports through the pane notice and opens nothing.
   */
  const openReset = (groupId: string) => {
    if (versionSelectionRequired) return;
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    if (
      scopeHoldsCompletion(
        resolvedIndex,
        programmeKey(groupId),
        completedCourseIds,
      )
    ) {
      openConfirmation(
        {
          operation: "reset",
          groupId,
          replacementGroupId: null,
          moduleVersions: null,
          moves: [],
          moduleMoves: [],
        },
        opener,
      );
      return;
    }
    setAttempt("reset");
    void programmes.moves({ kind: "reset", groupId }).then((preview) => {
      if (!preview) return;
      if (preview.moves.length === 0 && preview.moduleMoves.length === 0) {
        openConfirmation(
          {
            operation: "reset",
            groupId,
            replacementGroupId: null,
            moduleVersions: null,
            moves: [],
            moduleMoves: [],
          },
          opener,
        );
        return;
      }
      confirmationOpener.current = opener;
      askResetPull(groupId, false, preview);
    });
  };
  /** Answer the reset question, and continue to the pull question when the reset has one. */
  const answerReset = (removeCompletedCourses: boolean) => {
    if (versionSelectionRequired) return;
    const pending = confirmation?.operation === "reset" ? confirmation : null;
    if (!pending) return;
    setAttempt("reset");
    void programmes
      .moves({ kind: "reset", groupId: pending.groupId })
      .then((preview) => {
        if (!preview) return;
        if (preview.moves.length === 0 && preview.moduleMoves.length === 0) {
          confirm(removeCompletedCourses);
          return;
        }
        setConfirmation(null);
        askResetPull(pending.groupId, removeCompletedCourses, preview);
      });
  };
  const confirmationName = (groupId: string): string => {
    const module = placed.content.reports[groupId]?.root.module;
    return module ? moduleName(module, language) : groupId;
  };
  const returnConfirmationFocus = () => {
    focusOpener(confirmationOpener.current);
  };
  const closeDrawer = () => {
    const opener = drawerOpener.current;
    setActiveKey(null);
    drawerOpener.current = null;
    if (opener?.isConnected)
      requestAnimationFrame(() => opener.focus({ preventScroll: true }));
  };
  const toggleDrawer = (key: string) => {
    if (activeKey === key) {
      closeDrawer();
      return;
    }
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    drawerOpener.current = opener;
    captureDrawerAnchor(opener);
    setActiveKey(key);
  };
  const renderNode = (
    node: ResolvedNode,
    depth: number,
    directProgramme = false,
  ): React.ReactNode => {
    const display = displayContents(node);
    const children = display.children.map((child) =>
      renderNode(child, node.node.transparent ? depth : depth + 1),
    );
    if (node.node.transparent) return children;
    const isUnplaced = node.node.kind === "unplaced";
    const rowCourses = holderCourseMap.get(node.node.key) ?? display.courses;
    const groupId = isUnplaced ? null : (node.node.module?.group_id ?? null);
    return (
      <StructureNodeRow
        key={node.node.key}
        resolved={node}
        courses={rowCourses}
        notes={display.notes}
        depth={depth}
        active={activeKey === node.node.key}
        onOpen={() => toggleDrawer(node.node.key)}
        drag={drag}
        children={children.length ? children : undefined}
        programmeActions={
          directProgramme && groupId && !versionSelectionRequired
            ? {
                onReplace: () => openPicker({ kind: "replace", groupId }),
                onReset: () => openReset(groupId),
                onDelete: () =>
                  openConfirmation({
                    operation: "delete",
                    groupId,
                    replacementGroupId: null,
                    moduleVersions: null,
                    moves: [],
                    moduleMoves: [],
                  }),
              }
            : undefined
        }
      />
    );
  };
  // The Add row sits between the last programme and the global Unplaced studies row.
  const rootContents = displayContents(base);
  const rows = rootContents.children.map((child) =>
    renderNode(child, 0, child.node.kind !== "unplaced"),
  );
  const unplacedIndex = rootContents.children.findIndex(
    (child) => child.node.kind === "unplaced",
  );
  rows.splice(
    unplacedIndex < 0 ? rows.length : unplacedIndex,
    0,
    <div className="add-programme-slot" key="add-programme" ref={addRowHost}>
      <AddProgrammeRow
        onAdd={() => openPicker({ kind: "add" })}
        disabled={
          contentLoading ||
          programmes.pending !== null ||
          versionSelectionRequired
        }
      />
      {programmeGroupIds.length === 0 && (
        <div className="structure-empty-import">
          <ProfileTransfer store={store} importOnly />
        </div>
      )}
    </div>,
  );
  const help: readonly HelpSection[] = [
    {
      heading: (
        <HelpLink href="/docs/guide-structure#adding-a-programme">
          {t("Structure")}
        </HelpLink>
      ),
      body: (
        <>
          <p>
            {tn(
              "{link} or module by name or code. Choose an exact version when several are offered. Open a module row to choose alternatives or add courses through its drawer.",
              {
                link: (
                  <HelpLink href="/docs/guide-structure#adding-a-programme">
                    {t("Add a degree programme")}
                  </HelpLink>
                ),
              },
            )}
          </p>
          <p>
            {tn(
              "{link} holds selected courses with no place in a programme or module. Add a course here from its course menu, then place it where you want it. A course appears in one place and its completion is shared across tabs.",
              {
                link: (
                  <HelpLink href="/docs/guide-structure#unplaced-studies">
                    {t("Unplaced studies")}
                  </HelpLink>
                ),
              },
            )}
          </p>
        </>
      ),
    },
    {
      heading: (
        <HelpLink href="/docs/guide-structure-edit#dragging-courses-and-card-order">
          {t("Editing")}
        </HelpLink>
      ),
      body: (
        <>
          <p>
            {tn(
              "On desktop, {link} a course card to move or reorder it. On a touch screen, hold until the card lifts, then drag. The outline marks the drop position. Hold near the top or bottom to scroll. Dropping asks no confirmation, and a completed course keeps its completion.",
              {
                link: (
                  <HelpLink href="/docs/guide-structure-edit#dragging-courses-and-card-order">
                    {t("drag")}
                  </HelpLink>
                ),
              },
            )}
          </p>
          <p>
            {tn(
              "The programme menu and the module drawer {link} through a confirmation. Reset preserves completed courses. Reset all also clears completions held by the affected part. Read the confirmation before resetting, replacing or deleting a part.",
              {
                link: (
                  <HelpLink href="/docs/guide-structure-edit#resetting-a-part">
                    {t("restore official content")}
                  </HelpLink>
                ),
              },
            )}
          </p>
          <p>
            {tn(
              "Your programmes, choices, placements and card order are saved in this browser's {link}. Use the profile panel to export or import a plan. With no programme added, the import area is also shown below Add programme.",
              {
                link: (
                  <HelpLink href="/docs/guide-profiles">
                    {t("profile")}
                  </HelpLink>
                ),
              },
            )}
          </p>
        </>
      ),
    },
    ...(programmeGroupIds.length === 0 ? importHelp : []),
  ];
  return (
    <main
      className="pane-content structure-pane"
      role="tabpanel"
      aria-label={t("Structure of studies")}
    >
      <div
        className={`structure-layout${open ? " with-drawer" : ""}${helpOpen ? " with-help" : ""}`}
      >
        <div className="structure-help-row">
          <HelpTip
            title={t("Structure of studies")}
            explain="Explain structure of studies"
            sections={help}
            onOpenChange={setHelpOpen}
            keepOpenOnOutside={(target) =>
              target instanceof Element &&
              target.closest(".structure-tree") !== null
            }
          />
        </div>
        {contentError && (
          <ErrorNotice error={contentError} language={language} />
        )}
        <AnimatePresence>
          {importIssues && (
            <ImportNotice
              issues={importIssues}
              onDismiss={() => setImportIssues(null)}
            />
          )}
        </AnimatePresence>
        {editor.error && (
          <ErrorNotice error={editor.error} language={language} />
        )}
        {(attempt === "picker" || attempt === "reset") && programmes.error && (
          <ErrorNotice error={programmes.error} language={language} />
        )}
        {importBlocked && (
          <p className="error-notice" role="status">
            {t(
              "The plan import paused to preserve saved edits. Your profile is unchanged.",
            )}
          </p>
        )}
        {!contentError &&
          !placed.loading &&
          !importBlocked &&
          versionSelectionRequired &&
          selectionRequiredGroups.map((groupId) => (
            <ModuleVersionPicker
              key={groupId}
              groupId={groupId}
              disabled={
                programmes.pending !== null || editor.pendingModuleId !== null
              }
              onSelect={(module) => selectVersion(groupId, module)}
            />
          ))}
        {contentLoading ? (
          importBlocked ? null : (
            <div
              className="structure-skeleton"
              aria-label={t("Loading structure content")}
            >
              {Array.from({ length: 4 }, (_, index) => (
                <i key={index} />
              ))}
            </div>
          )
        ) : (
          !contentError && (
            <div className="structure-tree" ref={treeRef}>
              <LayoutGroup id="structure-items">
                <AnimatePresence>{rows}</AnimatePresence>
              </LayoutGroup>
            </div>
          )
        )}
        <StructureDrawer
          target={
            !contentLoading && !contentError && activeKey && shownDrawerResolved
              ? {
                  resolved: shownDrawerResolved,
                  programmeId: programmeIdsByKey.get(activeKey) ?? null,
                }
              : null
          }
          editor={editor}
          onClose={closeDrawer}
          index={resolvedIndex}
          onResetProgramme={(groupId) => openReset(groupId)}
        />
      </div>
      {pickError && <ErrorNotice error={pickError} language={language} />}
      <ProgrammeConfirmDialog
        operation={confirmation?.operation === "replace" ? "replace" : null}
        name={confirmation ? confirmationName(confirmation.groupId) : ""}
        replacementName={
          confirmation?.replacementGroupId
            ? confirmationName(confirmation.replacementGroupId)
            : ""
        }
        moduleFrom={confirmation?.moduleFrom}
        moves={confirmation?.moves ?? []}
        moduleMoves={confirmation?.moduleMoves ?? []}
        hasCompletedCourses={
          confirmation !== null &&
          scopeHoldsCompletion(
            resolvedIndex,
            programmeKey(confirmation.groupId),
            completedCourseIds,
          )
        }
        busy={programmes.pending !== null}
        error={attempt === "confirm" ? programmes.error : null}
        onCancel={() => setConfirmation(null)}
        onConfirm={(pull) => confirm(false, pull)}
        returnFocus={returnConfirmationFocus}
      />
      <ModuleRemoveDialog
        open={confirmation?.operation === "reset"}
        operation="reset"
        holderKind="programme"
        name={confirmation ? confirmationName(confirmation.groupId) : ""}
        hasEdits={false}
        hasCompletedCourses={
          confirmation !== null &&
          scopeHoldsCompletion(
            resolvedIndex,
            programmeKey(confirmation.groupId),
            completedCourseIds,
          )
        }
        busy={programmes.pending !== null}
        error={attempt === "confirm" ? programmes.error : null}
        onCancel={() => setConfirmation(null)}
        onKeep={() => answerReset(false)}
        onRemove={() => answerReset(true)}
        returnFocus={returnConfirmationFocus}
      />
      <ModuleRemoveDialog
        open={confirmation?.operation === "delete"}
        operation="remove"
        holderKind="programme"
        name={confirmation ? confirmationName(confirmation.groupId) : ""}
        hasEdits={false}
        hasCompletedCourses={
          confirmation !== null &&
          scopeHoldsCompletion(
            resolvedIndex,
            programmeKey(confirmation.groupId),
            completedCourseIds,
          )
        }
        busy={programmes.pending !== null}
        error={attempt === "confirm" ? programmes.error : null}
        onCancel={() => setConfirmation(null)}
        onKeep={() => confirm()}
        onRemove={() => confirm(true)}
        returnFocus={returnConfirmationFocus}
      />
      <CourseMoveConfirmDialog
        request={moveConfirm.request}
        onAnswer={moveConfirm.answer}
        returnFocus={() => focusOpener(moveOpener.current)}
      />
      <CourseMoveConfirmDialog
        request={
          resetPull
            ? {
                holder: resetPull.holder,
                moves: resetPull.moves,
                moduleMoves: resetPull.moduleMoves,
              }
            : null
        }
        busy={programmes.pending !== null}
        error={attempt === "confirm" ? programmes.error : null}
        onAnswer={answerResetPull}
        returnFocus={returnConfirmationFocus}
      />
      <div className="structure-root-overlay">
        {/* The picker anchors to the visible tab area, not to the scrolled tree content. */}
        <PickerOverlay
          open={picker !== null}
          onClose={() => closePicker()}
          eyebrow={`// ${t("Choose programme")}`}
          anchorClassName="structure-root-anchor"
        >
          <ModuleLookupBox
            open={picker !== null}
            pendingId={programmes.pending}
            onPick={pick}
          />
        </PickerOverlay>
      </div>
      {drag.lifted &&
        createPortal(
          <div
            className="structure-course-lifted structure-tree"
            style={{
              ...(drag.settleTarget ?? drag.lifted),
              transform: drag.settleTarget
                ? "none"
                : `translateY(${COURSE_DRAG_LIFT_Y}px) scale(${COURSE_DRAG_LIFT_SCALE})`,
              transformOrigin: "center",
              transition: drag.settleTarget
                ? "left 0.3s cubic-bezier(0.22, 0.8, 0.2, 1), top 0.3s cubic-bezier(0.22, 0.8, 0.2, 1), width 0.3s cubic-bezier(0.22, 0.8, 0.2, 1), height 0.3s cubic-bezier(0.22, 0.8, 0.2, 1), transform 0.3s cubic-bezier(0.22, 0.8, 0.2, 1)"
                : undefined,
            }}
            aria-hidden="true"
            inert
          >
            <StructureCard
              course={drag.lifted.course.course}
              completed={completedCourseIds.includes(
                drag.lifted.course.course.group_id,
              )}
              added={drag.lifted.course.added}
            />
          </div>,
          document.body,
        )}
    </main>
  );
}
