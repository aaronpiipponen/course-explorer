/** Discover composition over the selected, completed and custom browser sets and reports. */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import type { DiscoveryRequest, RecommendationsRequest } from "../../api/types";
import { useProfileSelector } from "../../state/useProfileSelector";
import {
  addCustomBasisCourse,
  chooseDiscoverBasis,
  removeCustomBasisCourse,
  setDiscoverOptions,
} from "./actions";
import type { DiscoverState } from "./state";
import { DiscoverBasis } from "./DiscoverBasis";
import { DiscoverControls, DiscoverListTabs } from "./DiscoverControls";
import { DiscoverResults } from "./DiscoverResults";
import { useDiscovery } from "./useDiscovery";
import { LEAVE_MS, useStagedDiscoverResults } from "./useStagedDiscoverResults";
import { useWording } from "../../shared/useWording";
import { useWebFeatures } from "../../app/useWebFeatures";
import { useMediaQuery } from "../../shared/useMediaQuery";
import { PHONE_CONTENT_QUERY } from "../../shared/viewport";
import { PhoneSheet } from "../../shared/PhoneSheet";
import { SLIDERS_ICON } from "../../shared/icons";
import { ModuleStructureHost } from "../structure/ModuleStructureHost";

/** Stable empty list for a profile with no custom basis courses. */
const EMPTY_COURSE_IDS: string[] = [];

/** Render discovery controls, basis and report results. */
export function DiscoverPane() {
  const { store, value: options } = useProfileSelector(
    (state) => state.discover,
  );
  const { t } = useWording();
  const { embeddings_enabled, inference_enabled, prerequisites_enabled } =
    useWebFeatures();
  const selected = useProfileSelector((state) => state.selectedCourseIds).value;
  const completed = useProfileSelector(
    (state) => state.completedCourseIds,
  ).value;
  const language = useProfileSelector((state) => state.language).value;
  // The available lists follow the site switches. Discover is hidden when both are off, so one
  // list is always available while this pane mounts.
  const availableLists = useMemo(() => {
    const lists: DiscoverState["list"][] = [];
    if (embeddings_enabled) lists.push("recommended", "recommended_modules");
    if (prerequisites_enabled) lists.push("next");
    return lists;
  }, [embeddings_enabled, prerequisites_enabled]);
  const effective = useMemo(
    () =>
      availableLists.includes(options.list)
        ? options
        : { ...options, list: availableLists[0] },
    [options, availableLists],
  );
  const chosenBasis =
    effective.basis === "selected"
      ? selected
      : effective.basis === "completed"
        ? completed
        : (effective.customCourseIds ?? EMPTY_COURSE_IDS);
  // Editing the custom list changes what the next calculation uses, but the calculation waits for
  // the basis overlay to close so a run of additions and removals costs one request.
  const holdBasis = effective.basis === "custom" && effective.basisExpanded;
  const [heldBasis, setHeldBasis] = useState(chosenBasis);
  useEffect(() => {
    if (!holdBasis) setHeldBasis(chosenBasis);
  }, [chosenBasis, holdBasis]);
  const requestBasis = holdBasis ? heldBasis : chosenBasis;
  const request = useMemo<DiscoveryRequest>(
    () => ({
      selected_courses:
        effective.basis === "selected" ? requestBasis : EMPTY_COURSE_IDS,
      completed_courses:
        effective.basis === "completed" ? requestBasis : EMPTY_COURSE_IDS,
      custom_courses:
        effective.basis === "custom" ? requestBasis : EMPTY_COURSE_IDS,
      basis: effective.basis,
      mode: effective.mode,
      display_language: language,
      include_inferred: inference_enabled,
      active_only: effective.activeOnly,
    }),
    [
      requestBasis,
      effective.basis,
      effective.mode,
      effective.activeOnly,
      language,
      inference_enabled,
    ],
  );
  const recommendationsRequest = useMemo<RecommendationsRequest>(
    () => ({
      selected_courses:
        effective.basis === "selected" ? requestBasis : EMPTY_COURSE_IDS,
      completed_courses:
        effective.basis === "completed" ? requestBasis : EMPTY_COURSE_IDS,
      custom_courses:
        effective.basis === "custom" ? requestBasis : EMPTY_COURSE_IDS,
      basis: effective.basis,
      display_language: language,
      active_only: effective.activeOnly,
    }),
    [requestBasis, effective.basis, effective.activeOnly, language],
  );
  const hasBasis = requestBasis.length > 0;
  const {
    list: shownList,
    next,
    similarity,
    modules,
    loading,
    error,
  } = useDiscovery(effective.list, request, recommendationsRequest, hasBasis);
  const moduleType = effective.moduleType;
  const requestKey = useMemo(
    () =>
      JSON.stringify([
        effective.list,
        effective.basis,
        effective.activeOnly,
        effective.mode,
        requestBasis,
        language,
        inference_enabled,
      ]),
    [
      effective.list,
      effective.basis,
      effective.activeOnly,
      effective.mode,
      requestBasis,
      language,
      inference_enabled,
    ],
  );
  const staged = useStagedDiscoverResults(
    {
      requestKey,
      list: shownList,
      next,
      similarity,
      modules,
      selectedFilter: effective.selectedFilter,
      activeOnly: effective.activeOnly,
      moduleType,
    },
    { loading, requestedList: effective.list },
  );
  // The filters that narrow the rows on screen: Active only on every list, Type on the modules, and
  // the Selected choice on the two course lists.
  const narrowing = useMemo(
    () => [
      ...(staged.view.activeOnly ? (["Active only"] as const) : []),
      ...(staged.view.list === "recommended_modules" &&
      staged.view.moduleType !== null
        ? (["Type"] as const)
        : []),
      ...(staged.view.list !== "recommended_modules" &&
      staged.view.selectedFilter !== "any"
        ? [
            staged.view.selectedFilter === "selected"
              ? ("Selected" as const)
              : ("Not selected" as const),
          ]
        : []),
    ],
    [
      staged.view.activeOnly,
      staged.view.list,
      staged.view.selectedFilter,
      staged.view.moduleType,
    ],
  );
  const filtersPending =
    effective.selectedFilter !== staged.view.selectedFilter ||
    moduleType !== staged.view.moduleType;
  const resultsContentKey = `${staged.view.requestKey}|${staged.view.selectedFilter}|${staged.view.moduleType}`;
  // The structure host mounts on the module list and stays, because its session is never reset by
  // its caller. Its complete structure answers the exclusion of modules the profile already holds.
  const [structureWanted, setStructureWanted] = useState(false);
  useEffect(() => {
    if (effective.list === "recommended_modules") setStructureWanted(true);
  }, [effective.list]);
  const phone = useMediaQuery(PHONE_CONTENT_QUERY);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const optionsTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!phone) setOptionsOpen(false);
  }, [phone]);
  const closeOptions = useCallback((reason: "dismiss" | "leave") => {
    setOptionsOpen(false);
    if (reason === "dismiss") optionsTrigger.current?.focus();
  }, []);
  const change = useCallback(
    (patch: Partial<DiscoverState>) => {
      if (patch.basis !== undefined) chooseDiscoverBasis(store, patch.basis);
      else setDiscoverOptions(store, patch);
    },
    [store],
  );
  const setBasisExpanded = useCallback(
    (basisExpanded: boolean) => setDiscoverOptions(store, { basisExpanded }),
    [store],
  );
  const changeBasis = useCallback(
    (basis: DiscoverState["basis"]) => change({ basis }),
    [change],
  );
  const addBasisCourse = useCallback(
    (groupId: string) => addCustomBasisCourse(store, groupId),
    [store],
  );
  const removeBasisCourse = useCallback(
    (groupId: string) => removeCustomBasisCourse(store, groupId),
    [store],
  );
  const controls = (
    <DiscoverControls
      options={effective}
      showTabs={!phone}
      phone={phone}
      onChange={change}
    />
  );

  return (
    <ModuleStructureHost wanted={structureWanted}>
      <main
        className="pane-content discover-pane"
        role="tabpanel"
        aria-label={t("Discover")}
      >
        <div className="discover-main">
          {phone && (
            <div className="discover-phone-head">
              <DiscoverListTabs options={effective} onChange={change} />
              <button
                ref={optionsTrigger}
                className="phone-options-trigger discover-settings-trigger"
                type="button"
                aria-label={t("Discover options")}
                aria-expanded={optionsOpen}
                onClick={() => setOptionsOpen(true)}
              >
                {SLIDERS_ICON}
              </button>
            </div>
          )}
          {!phone && controls}
          <div className="discover-phone-body">
            <DiscoverBasis
              basis={effective.basis}
              courseIds={chosenBasis}
              phone={phone}
              expanded={effective.basisExpanded}
              onExpandedChange={setBasisExpanded}
              onBasisChange={changeBasis}
              onAdd={addBasisCourse}
              onRemove={removeBasisCourse}
            />
            <div
              className="discover-results-stage"
              data-leaving={hasBasis && staged.leaving ? "true" : undefined}
              data-static={!hasBasis ? "true" : undefined}
              style={{ "--discover-leave": `${LEAVE_MS}ms` } as CSSProperties}
            >
              <DiscoverResults
                key={resultsContentKey}
                next={staged.view.next}
                similarity={staged.view.similarity}
                modules={staged.view.modules}
                moduleType={staged.view.moduleType}
                list={staged.view.list}
                basis={effective.basis}
                requested={effective.list}
                selectedFilter={staged.view.selectedFilter}
                selectedCourseIds={selected}
                loading={loading}
                error={error}
                hasBasis={hasBasis}
                leaving={staged.leaving}
                pending={filtersPending}
                narrowing={narrowing}
              />
            </div>
          </div>
        </div>
        <PhoneSheet
          open={phone && optionsOpen}
          title={t("Discover options")}
          onClose={closeOptions}
        >
          {controls}
        </PhoneSheet>
      </main>
    </ModuleStructureHost>
  );
}
