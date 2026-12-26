/**
 * The structure operations of the module action menu, mounted once above the surface that draws
 * the menus and shared with them through context.
 *
 * The session mounts once the surface sets `wanted`. The Search and Prerequisites surfaces set it
 * when a module menu opens, and the Recommended modules list sets it when that list shows. The
 * host runs none of the Structure tab's pending-plan placement, and its session keeps the placed
 * record in step with the projection the same way the tab does. Its dialogs are the ones the tab
 * itself uses.
 */
import {
  createContext,
  memo,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  CatalogueModule,
  ModuleLookupGroup,
  ModuleSummary,
} from "../../api/types";
import type { DisplayLanguage } from "../../state/types";
import { useProfileSelector } from "../../state/useProfileSelector";
import { useCurrentProfileId } from "../../state/useCurrentProfile";
import { useNotice } from "../../shared/useNotice";
import { useUndo } from "../../shared/useUndo";
import { useWording } from "../../shared/useWording";
import { uiText, type UiTextKey } from "../../shared/wording";
import { useCatalogueRead } from "../../shared/course/useCatalogueRead";
import { moduleGroup } from "../../shared/course/narrowing";
import {
  unplacedLink,
  unplacedRemovalLink,
} from "../../shared/course/unplacedLinks";
import { CourseMoveConfirmDialog } from "./CourseMoveConfirmDialog";
import { scopeHoldsCompletion } from "./edits";
import { modulePlace, programmeKey, type ModulePlace } from "./model";
import { ModuleRemoveDialog } from "./ModuleRemoveDialog";
import { ModuleVersionHandoff } from "./ModuleVersionHandoff";
import { moduleName } from "./presentation";
import { useModuleRemoval } from "./useModuleRemoval";
import { useModuleVersionHandoff } from "./useModuleVersionHandoff";
import { useStructureSession } from "./useStructureSession";

/** The structure operations one module action menu offers. */
export type ModuleStructureApi = {
  loading: boolean;
  error: Error | null;
  place(groupId: string): ModulePlace;
  /**
   * The module's catalogue group with a stored version, or null when it has none, when the
   * catalogue is not loaded, while a plan waits, or while a version choice is required.
   */
  group(groupId: string): ModuleLookupGroup | null;
  /** Place the group in Unplaced studies through the version hand-off and the editor. */
  addToUnplaced(group: ModuleLookupGroup, opener: HTMLElement | null): void;
  removeFromUnplaced(module: ModuleSummary, opener: HTMLElement | null): void;
  addProgramme(group: ModuleLookupGroup, opener: HTMLElement | null): void;
  removeProgramme(module: ModuleSummary, opener: HTMLElement | null): void;
};

const ModuleStructureContext = createContext<ModuleStructureApi | null>(null);

/** Return the structure operations of the nearest mounted host, or null before it mounts. */
export function useModuleStructure(): ModuleStructureApi | null {
  return useContext(ModuleStructureContext);
}

/**
 * Provide the module structure operations to the menus below once `wanted` is set.
 *
 * `wanted` is never reset by the caller, so the session stays mounted after the first open.
 */
export function ModuleStructureHost({
  wanted,
  children,
}: {
  wanted: boolean;
  children: ReactNode;
}) {
  const [api, setApi] = useState<ModuleStructureApi | null>(null);
  return (
    <ModuleStructureContext.Provider value={api}>
      {children}
      {wanted && <ModuleStructureSession onApi={setApi} />}
    </ModuleStructureContext.Provider>
  );
}

type Announcement = {
  kind: "added" | "moved" | "movedFrom";
  module: Pick<ModuleSummary, "group_id" | "code" | "name_fi" | "name_en">;
  holder?: ModuleSummary;
};

const ANNOUNCEMENT_KEYS: Record<Announcement["kind"], UiTextKey> = {
  added: "Added {name} to Unplaced studies",
  moved: "Moved {name} to Unplaced studies",
  movedFrom: "Moved {name} from {holder} to Unplaced studies",
};

type Intent = "unplaced" | "programme";

/** Hold the session and its dialogs, and report the operations to the host. */
const ModuleStructureSession = memo(function ModuleStructureSession({
  onApi,
}: {
  onApi(api: ModuleStructureApi): void;
}) {
  const notice = useNotice();
  const undo = useUndo();
  const { language } = useWording();
  // The menu's notice wording replaces the editor's on the one add path the host reaches, and
  // that wording is the step's label too.
  const announcementRef = useRef<Announcement | null>(null);
  const announcementText =
    (announcement: Announcement) => (displayLanguage: DisplayLanguage) =>
      uiText(displayLanguage, ANNOUNCEMENT_KEYS[announcement.kind], {
        name: moduleName(announcement.module, displayLanguage),
        holder: announcement.holder
          ? moduleName(announcement.holder, displayLanguage)
          : "",
      });
  const session = useStructureSession({
    notify: (text, undoable) => {
      const announcement = announcementRef.current;
      announcementRef.current = null;
      if (!announcement) {
        if (undoable) undo.show(text);
        else notice.show(text);
        return;
      }
      const message = announcementText(announcement);
      if (undoable) undo.show(message, { link: unplacedLink });
      else notice.show(message, undefined, { link: unplacedLink });
    },
    stepLabel: () => {
      const announcement = announcementRef.current;
      return announcement === null ? null : announcementText(announcement);
    },
  });
  const { editor, programmes } = session;
  // A failed add reaches no notice, so the announcement it chose must not wait for a later one.
  useEffect(() => {
    if (editor.error) announcementRef.current = null;
  }, [editor.error]);
  const { value: completedCourseIds } = useProfileSelector(
    (state) => state.completedCourseIds,
  );
  const catalogue = useCatalogueRead(true);
  const profileId = useCurrentProfileId();
  const intent = useRef<Intent>("unplaced");
  const dialogOpener = useRef<HTMLElement | null>(null);
  const [programmeDelete, setProgrammeDelete] = useState<ModuleSummary | null>(
    null,
  );
  const unplacedNode = session.base.children.find(
    (child) => child.node.kind === "unplaced",
  )!.node;
  const handoff = useModuleVersionHandoff(
    (module: CatalogueModule) => {
      if (intent.current === "unplaced") editor.addModule(module, unplacedNode);
      else
        void programmes.run({
          kind: "add",
          groupId: module.group_id,
          versionId: module.source_version_id,
        });
    },
    null,
    profileId,
  );
  const removal = useModuleRemoval(
    {
      hasNodeEdits: editor.hasNodeEdits,
      deselectRuleModule: (module, removedCourseIds) => {
        const removed = editor.deselectRuleModule(module, removedCourseIds);
        // A failed removal reports through the editor's error and shows no success notice.
        // The removal the editor recorded is the step, so this notice carries no label of its own.
        if (removed)
          undo.show(
            (displayLanguage) =>
              uiText(displayLanguage, "Removed {name} from Unplaced studies", {
                name: moduleName(module, displayLanguage),
              }),
            { link: unplacedRemovalLink },
          );
        return removed;
      },
    },
    session.resolvedIndex,
    completedCourseIds,
  );
  const place = (groupId: string) =>
    modulePlace(session.base, session.programmeGroupIds, groupId);
  /** Hand a group to the version prompt, which skips it for the one version the profile holds. */
  const choose = (
    group: ModuleLookupGroup,
    next: Intent,
    announcement: Announcement | null,
    opener: HTMLElement | null,
  ) => {
    dialogOpener.current = opener;
    intent.current = next;
    announcementRef.current = announcement;
    const stored = session.moduleVersions[group.group_id];
    const held = group.candidates.filter(
      (candidate) => candidate.source_version_id === stored,
    );
    handoff.activate(held.length > 0 ? { ...group, candidates: held } : group);
  };
  const placeInUnplaced = (
    group: ModuleLookupGroup,
    opener: HTMLElement | null,
  ) => {
    const current = place(group.group_id);
    const announcement: Announcement = {
      kind:
        current.kind === "held"
          ? "movedFrom"
          : current.kind === "programme"
            ? "moved"
            : "added",
      module: group,
      holder: current.kind === "held" ? current.holder : undefined,
    };
    choose(group, "unplaced", announcement, opener);
  };
  const api: ModuleStructureApi = {
    // The Structure tab alone places a waiting plan and takes a missing version choice, so the
    // menu offers no structure item until then.
    loading: (session.contentLoading && !session.pending) || catalogue.loading,
    error:
      catalogue.error ??
      session.contentError ??
      editor.error ??
      programmes.error,
    place,
    group: (groupId) =>
      catalogue.catalogue &&
      !session.pending &&
      !session.versionSelectionRequired
        ? moduleGroup(catalogue.catalogue.modules, groupId)
        : null,
    addToUnplaced: placeInUnplaced,
    removeFromUnplaced: (module, opener) => removal.remove(module, opener),
    addProgramme: (group, opener) => choose(group, "programme", null, opener),
    removeProgramme: (module, opener) => {
      dialogOpener.current = opener;
      setProgrammeDelete(module);
    },
  };
  useEffect(() => onApi(api));
  const returnFocus = () =>
    dialogOpener.current?.focus({ preventScroll: true });
  const deleteHoldsCompletion =
    programmeDelete !== null &&
    scopeHoldsCompletion(
      session.resolvedIndex,
      programmeKey(programmeDelete.group_id),
      completedCourseIds,
    );
  const runDelete = (removeCompletedCourses: boolean) => {
    const target = programmeDelete;
    if (!target) return;
    void programmes
      .run({ kind: "delete", groupId: target.group_id }, removeCompletedCourses)
      .then((success) => {
        if (success) setProgrammeDelete(null);
      });
  };
  return (
    <>
      <ModuleRemoveDialog
        open={programmeDelete !== null}
        operation="remove"
        holderKind="programme"
        name={programmeDelete ? moduleName(programmeDelete, language) : ""}
        hasEdits={false}
        hasCompletedCourses={deleteHoldsCompletion}
        busy={programmes.pending !== null}
        error={programmes.error}
        onCancel={() => setProgrammeDelete(null)}
        onKeep={() => runDelete(false)}
        onRemove={() => runDelete(true)}
        returnFocus={returnFocus}
      />
      {removal.dialog}
      <ModuleVersionHandoff
        group={handoff.group}
        cancelRef={handoff.cancelRef}
        disabled={programmes.pending !== null}
        onCancel={() => {
          announcementRef.current = null;
          handoff.cancel();
        }}
        onSelect={handoff.pick}
        returnFocus={returnFocus}
      />
      <CourseMoveConfirmDialog
        request={session.moveConfirm.request}
        onAnswer={session.moveConfirm.answer}
        returnFocus={returnFocus}
      />
    </>
  );
});
