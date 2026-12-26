/**
 * The structure session: the profile's structure state, its hydrated content, the resolved
 * projection and the editor and programme operations over them.
 *
 * Every surface that writes the structure calls this one hook, so the Structure tab and the module
 * action menu compute the same projection and persist the same course holders.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { CourseSummary } from "../../api/types";
import type { UndoLabel } from "../../state/history";
import type { DisplayLanguage } from "../../state/types";
import { useProfileSelector } from "../../state/useProfileSelector";
import { useCurrentProfileId } from "../../state/useCurrentProfile";
import { useWording } from "../../shared/useWording";
import { pendingImportModuleIds } from "../imports/plan";
import {
  useCourseMoveConfirm,
  type CourseMoveAnswer,
  type CourseMoveRequest,
} from "./CourseMoveConfirmDialog";
import {
  buildProgrammeForest,
  courseHolders,
  indexResolved,
  resolveStructure,
  NO_CONTENT,
  type PlacedContent,
  type ResolvedNode,
} from "./model";
import { applyStructure } from "./actions";
import { moduleVersionKey } from "./moduleVersions";
import { emptyEdits, type StructureEdits } from "./state";
import { usePlacedContent } from "./usePlacedContent";
import { useProgrammeActions } from "./useProgrammeActions";
import { useStructureEditor } from "./useStructureEditor";

function stringPlacements(placements: Record<string, string | null>): string[] {
  return Object.entries(placements)
    .filter(([, target]) => typeof target === "string")
    .map(([id]) => id);
}

function dedupe(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}

const emptyProjection = (language: DisplayLanguage): ResolvedNode =>
  resolveStructure(
    buildProgrammeForest([], language),
    emptyEdits(),
    NO_CONTENT,
    language,
  );

/**
 * Compute the structure projection and its operations for the open profile.
 *
 * `notify` receives the editor's success notices. The hook writes only the derived course holders
 * of a complete projection and the selection migration that follows them. The pending-plan
 * placement stays with the Structure tab.
 */
export function useStructureSession(options: {
  notify(text: (language: DisplayLanguage) => string, undoable?: boolean): void;
  /** The formatter a caller shows in place of the editor's module notice, or null for its text. */
  stepLabel?: () => UndoLabel | null;
}) {
  const { store, value: programmeGroupIds } = useProfileSelector(
    (state) => state.structure.programmeGroupIds,
  );
  const { value: choices } = useProfileSelector(
    (state) => state.structure.choices,
  );
  const { value: coursePlacements } = useProfileSelector(
    (state) => state.structure.coursePlacements,
  );
  const { value: modulePlacements } = useProfileSelector(
    (state) => state.structure.modulePlacements,
  );
  const { value: moduleVersions } = useProfileSelector(
    (state) => state.structure.moduleVersions,
  );
  const { value: selected } = useProfileSelector(
    (state) => state.selectedCourseIds,
  );
  const { value: pendingPlanImport } = useProfileSelector(
    (state) => state.pendingPlanImport,
  );
  const pending = pendingPlanImport !== null;
  // A plan can hold a module the official rule does not name, which needs its own report.
  const capturedModuleIds = useMemo(
    () => (pendingPlanImport ? pendingImportModuleIds(pendingPlanImport) : []),
    [pendingPlanImport],
  );
  const { language } = useWording();
  const edits = useMemo(
    () => ({ choices, coursePlacements, modulePlacements }),
    [choices, coursePlacements, modulePlacements],
  );
  // One hydration owner loads every report and summary the tree needs, programmes included.
  const placed = usePlacedContent(
    useMemo(
      () => dedupe([...selected, ...stringPlacements(coursePlacements)]),
      [selected, coursePlacements],
    ),
    useMemo(
      () =>
        dedupe([
          ...programmeGroupIds,
          ...stringPlacements(modulePlacements),
          ...capturedModuleIds,
        ]),
      [programmeGroupIds, modulePlacements, capturedModuleIds],
    ),
    moduleVersions,
    pending,
  );
  const contentSelectionKey = useMemo(
    () => moduleVersionKey(moduleVersions),
    [moduleVersions],
  );
  // One confirmation lists the courses an addition pulls out of the nodes they are in.
  const moveConfirm = useCourseMoveConfirm();
  const moveOpener = useRef<HTMLElement | null>(null);
  const confirmMoves = (
    request: CourseMoveRequest,
  ): Promise<CourseMoveAnswer> => {
    moveOpener.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    return moveConfirm.confirm(request);
  };
  const programmes = useProgrammeActions(
    placed.content,
    placed.extend,
    confirmMoves,
    placed.datasetIdentity,
    contentSelectionKey,
  );
  const [loadedOnce, setLoadedOnce] = useState(false);
  useEffect(() => {
    if (!placed.loading) setLoadedOnce(true);
  }, [placed.loading]);
  const [resolutionError, setResolutionError] = useState<Error | null>(null);
  // Only the first load shows a skeleton tree. A pending plan holds the tree until placement.
  const contentLoading = pending || (!loadedOnce && placed.loading);
  const contentError = placed.error ?? resolutionError;
  // One display input is complete when every programme report and every string placement it
  // references exists, except a root the server still needs an explicit version for. Completeness
  // is checked by identity before any forest is built.
  const completeInput = useMemo(() => {
    if (contentLoading || contentError) return null;
    const required = new Set(placed.versionSelectionRequiredIds);
    if (
      programmeGroupIds.some(
        (id) => !required.has(id) && !placed.content.reports[id],
      )
    )
      return null;
    if (
      stringPlacements(edits.modulePlacements).some(
        (id) => !required.has(id) && !placed.content.reports[id],
      )
    )
      return null;
    if (
      Object.entries(edits.coursePlacements).some(
        ([id, target]) =>
          typeof target === "string" && !placed.content.courses.has(id),
      )
    )
      return null;
    return {
      datasetIdentity: placed.datasetIdentity,
      programmeGroupIds,
      edits,
      content: placed.content,
    };
  }, [
    contentLoading,
    contentError,
    placed.datasetIdentity,
    placed.content,
    placed.versionSelectionRequiredIds,
    programmeGroupIds,
    edits,
  ]);
  // A complete input is held across a changed selection, so a chosen module or version keeps the
  // previous forest on screen while its reports load. Only a dataset or profile change drops it.
  const currentProfileId = useCurrentProfileId();
  const [lastComplete, setLastComplete] = useState<{
    profileId: string;
    datasetIdentity: string;
    programmeGroupIds: readonly string[];
    edits: StructureEdits;
    content: PlacedContent;
  } | null>(null);
  useEffect(() => {
    if (!completeInput) return;
    setLastComplete({
      profileId: currentProfileId,
      datasetIdentity: completeInput.datasetIdentity,
      programmeGroupIds: completeInput.programmeGroupIds,
      edits: completeInput.edits,
      content: completeInput.content,
    });
  }, [completeInput, currentProfileId]);
  const chosen =
    completeInput ??
    (lastComplete &&
    lastComplete.profileId === currentProfileId &&
    lastComplete.datasetIdentity === placed.datasetIdentity
      ? lastComplete
      : null);
  // The language projects the chosen input, so held content follows the live language.
  const chosenProjection = useMemo(
    () =>
      chosen
        ? resolveStructure(
            buildProgrammeForest(
              chosen.programmeGroupIds.flatMap((id) => {
                const report = chosen.content.reports[id];
                return report ? [report] : [];
              }),
              language,
            ),
            chosen.edits,
            chosen.content,
            language,
          )
        : null,
    [chosen, language],
  );
  const base = chosenProjection ?? emptyProjection(language);
  // Root groups needing a version come from the server's own settlement, while nested groups come
  // from selected, unsuppressed references in the resolved projection. This one gate suspends
  // pending placement, reconciliation and editing, and keeps the required pickers reachable. A
  // reference the stored edits remove renders nothing, so it needs no selection and asks for none.
  const selectionRequiredGroups = useMemo(
    () =>
      dedupe([
        ...placed.versionSelectionRequiredIds,
        ...(pending ? [] : base.versionSelectionRequiredIds),
      ]),
    [
      placed.versionSelectionRequiredIds,
      base.versionSelectionRequiredIds,
      pending,
    ],
  );
  const versionSelectionRequired = selectionRequiredGroups.length > 0;
  const renderedStructureKey = useMemo(
    () =>
      JSON.stringify([
        programmeGroupIds,
        choices,
        coursePlacements,
        modulePlacements,
        contentSelectionKey,
      ]),
    [
      programmeGroupIds,
      choices,
      coursePlacements,
      modulePlacements,
      contentSelectionKey,
    ],
  );
  // The one writer of the placed record. It stores the holders of the rendered projection and runs
  // the selection migration with them, so a course the projection no longer places leaves the
  // selection unless it is completed. A root that still needs a version owns no reconciled subtree.
  useEffect(() => {
    if (!completeInput || !chosenProjection || pending) return;
    if (selectionRequiredGroups.length > 0) return;
    const projected = courseHolders(chosenProjection);
    applyStructure(store, (state) => {
      if (state.pendingPlanImport !== null) return null;
      const structure = state.structure;
      const latestKey = JSON.stringify([
        structure.programmeGroupIds,
        structure.choices,
        structure.coursePlacements,
        structure.modulePlacements,
        moduleVersionKey(structure.moduleVersions),
      ]);
      if (latestKey !== renderedStructureKey) return null;
      if (JSON.stringify(structure.courseHolders) === JSON.stringify(projected))
        return null;
      return {
        next: {
          programmeGroupIds: [...structure.programmeGroupIds],
          choices: structure.choices,
          coursePlacements: structure.coursePlacements,
          modulePlacements: structure.modulePlacements,
          moduleVersions: { ...structure.moduleVersions },
          courseHolders: projected,
          courseOrder: [...structure.courseOrder],
        },
      };
    });
  }, [
    chosenProjection,
    completeInput,
    pending,
    renderedStructureKey,
    selectionRequiredGroups,
    store,
  ]);
  const resolvedIndex = useMemo(() => indexResolved(base), [base]);
  const freeIds = useMemo(
    () =>
      selected.filter(
        (id) => !base.subtree.some((course) => course.group_id === id),
      ),
    [selected, base],
  );
  const freeCourses = useMemo(
    () =>
      freeIds
        .map((id) => placed.content.courses.get(id))
        .filter((course): course is CourseSummary => course !== undefined),
    [freeIds, placed.content],
  );
  const editor = useStructureEditor({
    resolved: base,
    freeIds,
    content: placed.content,
    extend: placed.extend,
    notify: options.notify,
    stepLabel: options.stepLabel,
    confirmMoves,
    contentDatasetIdentity: placed.datasetIdentity,
    contentSelectionKey,
    locked: selectionRequiredGroups.length > 0,
  });
  return {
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
    confirmMoves,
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
    freeIds,
    freeCourses,
    editor,
  };
}
