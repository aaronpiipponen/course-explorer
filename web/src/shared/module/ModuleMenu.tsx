/** One accessible module action menu: its courses, its structure actions and its Discover actions. */
import { useEffect, useRef, useState, type ReactElement } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import type { CourseSummary, ModuleSummary } from "../../api/types";
import { useWebFeatures } from "../../app/useWebFeatures";
import { useDiscoverFromBasis } from "../../features/discover/useDiscoverFromBasis";
import { useModuleStructure } from "../../features/structure/ModuleStructureHost";
import {
  moduleName,
  nodeWordingKind,
} from "../../features/structure/presentation";
import { ErrorNotice } from "../ErrorNotice";
import { creditsText } from "../course/presentation";
import { useAction } from "../useAction";
import { useWording } from "../useWording";
import { ModuleMemberList } from "./ModuleMemberList";

/**
 * Render one module action menu around its trigger.
 *
 * `members` is the course list the caller supplies for **Show courses** and for the Discover
 * actions, and `membersDisabled` disables those entries while the caller's member list is still
 * settling. The structure items appear only inside a mounted structure host. While the structure
 * loads they render disabled, and for a module with a stored catalogue version they follow the
 * module's place in the structure.
 */
export function ModuleMenu({
  module,
  members,
  membersDisabled = false,
  children,
  open,
  onOpenChange,
}: {
  module: ModuleSummary;
  members: readonly CourseSummary[];
  membersDisabled?: boolean;
  children: ReactElement;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const structure = useModuleStructure();
  const { embeddings_enabled, prerequisites_enabled } = useWebFeatures();
  const { language, t } = useWording();
  const { runAction, error } = useAction();
  const [listOpen, setListOpen] = useState(false);
  // The list mounts at its first opening and stays, so it can animate closed.
  const [listMounted, setListMounted] = useState(false);
  // Only the menu that started an operation shows the host's failure after it closes.
  const [acted, setActed] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const discover = useDiscoverFromBasis(() =>
    triggerRef.current?.focus({ preventScroll: true }),
  );
  const pointerClosed = useRef(false);
  useEffect(() => {
    if (open) setActed(false);
  }, [open]);
  const group = structure?.group(module.group_id) ?? null;
  const place = structure && group ? structure.place(module.group_id) : null;
  const run = (operation: () => void) => {
    setActed(true);
    onOpenChange(false);
    runAction(operation);
  };
  const showCourses = () => {
    // The list mounts closed and opens on the next frame, so its transition runs from the click.
    setListMounted(true);
    requestAnimationFrame(() => setListOpen(true));
    onOpenChange(false);
  };
  const discoverDisabled = membersDisabled || members.length === 0;
  const openDiscover = (list: "next" | "recommended" | "recommended_modules") =>
    run(() =>
      discover.open({
        courseIds: members.map((member) => member.group_id),
        list,
        label: (displayLanguage) =>
          module.code ?? moduleName(module, displayLanguage),
      }),
    );
  const isProgramme = place?.kind === "programme";
  const hasDiscovery = embeddings_enabled || prerequisites_enabled;
  const hasStructureItems =
    structure !== null && (structure.loading || group !== null);
  return (
    <>
      <DropdownMenu.Root modal={false} open={open} onOpenChange={onOpenChange}>
        <DropdownMenu.Trigger
          ref={triggerRef}
          asChild
          onPointerDown={(event) => event.preventDefault()}
        >
          {children}
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            className="course-menu"
            side="bottom"
            align="center"
            sideOffset={3}
            updatePositionStrategy="always"
            hideWhenDetached
            onPointerDownOutside={() => {
              pointerClosed.current = true;
            }}
            onCloseAutoFocus={(event) => {
              // A pointer on another surface must never pull focus back from what it just
              // opened, and the list overlay owns focus while it is open.
              event.preventDefault();
              if (pointerClosed.current || listOpen) {
                pointerClosed.current = false;
                return;
              }
              const trigger = triggerRef.current;
              if (trigger?.isConnected) trigger.focus({ preventScroll: true });
            }}
          >
            <DropdownMenu.Label className="course-menu-title">
              <span className="course-menu-facts">
                <span className="course-menu-code">{module.code ?? ""}</span>
                {module.credits_min !== null && (
                  <span className="course-credit">
                    {creditsText(module, language)}
                  </span>
                )}
                <span className="course-menu-kind">
                  {t(nodeWordingKind({ kind: "module", module }))}
                </span>
              </span>
              <span className="course-menu-name">
                {moduleName(module, language)}
              </span>
            </DropdownMenu.Label>
            <DropdownMenu.Separator />
            {hasDiscovery && (
              <>
                {embeddings_enabled && (
                  <DropdownMenu.Item
                    onSelect={() => openDiscover("recommended")}
                    disabled={discoverDisabled}
                  >
                    {t("Similar courses")}
                    <span aria-hidden="true">→</span>
                  </DropdownMenu.Item>
                )}
                {embeddings_enabled && (
                  <DropdownMenu.Item
                    onSelect={() => openDiscover("recommended_modules")}
                    disabled={discoverDisabled}
                  >
                    {t("Similar modules")}
                    <span aria-hidden="true">→</span>
                  </DropdownMenu.Item>
                )}
                {prerequisites_enabled && (
                  <DropdownMenu.Item
                    onSelect={() => openDiscover("next")}
                    disabled={discoverDisabled}
                  >
                    {t("What this opens")}
                    <span aria-hidden="true">→</span>
                  </DropdownMenu.Item>
                )}
              </>
            )}
            {hasStructureItems && (
              <>
                {hasDiscovery && <DropdownMenu.Separator />}
                {structure.loading ? (
                  <>
                    <DropdownMenu.Item disabled>
                      {t("Add to Unplaced studies")}
                      <span aria-hidden="true">{t("structure")}</span>
                    </DropdownMenu.Item>
                    <DropdownMenu.Item disabled>
                      {t("Add as a programme")}
                      <span aria-hidden="true">{t("structure")}</span>
                    </DropdownMenu.Item>
                  </>
                ) : (
                  place &&
                  group && (
                    <>
                      <DropdownMenu.Item
                        onSelect={() =>
                          place.kind === "unplaced"
                            ? run(() =>
                                structure.removeFromUnplaced(
                                  module,
                                  triggerRef.current,
                                ),
                              )
                            : run(() =>
                                structure.addToUnplaced(
                                  group,
                                  triggerRef.current,
                                ),
                              )
                        }
                      >
                        {t(
                          place.kind === "absent"
                            ? "Add to Unplaced studies"
                            : place.kind === "unplaced"
                              ? "Remove from Unplaced studies"
                              : "Move to Unplaced studies",
                        )}
                        <span aria-hidden="true">{t("structure")}</span>
                      </DropdownMenu.Item>
                      <DropdownMenu.Item
                        onSelect={() =>
                          run(() =>
                            isProgramme
                              ? structure.removeProgramme(
                                  module,
                                  triggerRef.current,
                                )
                              : structure.addProgramme(
                                  group,
                                  triggerRef.current,
                                ),
                          )
                        }
                      >
                        {t(
                          isProgramme
                            ? "Remove as a programme"
                            : "Add as a programme",
                        )}
                        <span aria-hidden="true">{t("structure")}</span>
                      </DropdownMenu.Item>
                    </>
                  )
                )}
              </>
            )}
            {structure?.error && (
              <ErrorNotice error={structure.error} language={language} />
            )}
            {(hasDiscovery || hasStructureItems) && <DropdownMenu.Separator />}
            <DropdownMenu.Item
              onSelect={showCourses}
              disabled={membersDisabled}
            >
              {t("Show courses")}
              <span aria-hidden="true">↓</span>
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {error && <ErrorNotice error={error} language={language} />}
      {acted && !open && structure?.error && (
        <ErrorNotice error={structure.error} language={language} />
      )}
      {listMounted && (
        <ModuleMemberList
          module={module}
          members={members}
          open={listOpen}
          onClose={() => setListOpen(false)}
        />
      )}
      {discover.dialog}
    </>
  );
}
