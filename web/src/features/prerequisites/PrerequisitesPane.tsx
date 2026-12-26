/** Prerequisite graph controls, explicit route session and root/member overlays. */
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useIsPresent } from "framer-motion";
import { useProfileSelector } from "../../state/useProfileSelector";
import { useCourseSummaries } from "../../shared/course/useCourseSummaries";
import { courseName } from "../../shared/course/presentation";
import { ActivitySwitch } from "../../shared/ActivitySwitch";
import { OptionSwitch } from "../../shared/OptionSwitch";
import { ToggleChip } from "../../shared/ToggleChip";
import { HelpLink, HelpTip, type HelpSection } from "../../shared/HelpTip";
import { ErrorNotice } from "../../shared/ErrorNotice";
import { useAction } from "../../shared/useAction";
import { useNotice } from "../../shared/useNotice";
import { useWording } from "../../shared/useWording";
import { uiText, type UiTextKey } from "../../shared/wording";
import { useMediaQuery } from "../../shared/useMediaQuery";
import { PHONE_CONTENT_QUERY } from "../../shared/viewport";
import { SLIDERS_ICON, SWAP_ICON } from "../../shared/icons";
import { PhoneSheet } from "../../shared/PhoneSheet";
import { useWebFeatures } from "../../app/useWebFeatures";
import {
  setIncludeInferred,
  setIncludeRecommended,
  setPrerequisitesActiveOnly,
  setPrerequisitesBasis,
} from "./actions";
import { RootBox } from "./RootBox";
import { usePrerequisiteInputs } from "./usePrerequisiteInputs";
import { usePrerequisiteReport } from "./usePrerequisiteReport";
import { PrerequisiteGraph } from "./graph/PrerequisiteGraph";
import { evaluateGraphNodeStates } from "./graph/localState";
import { ignoredPartNotes } from "./graph/ignoredParts";
import { buildRouteSummary } from "./route/route";
import { useMinimumRoute } from "./route/useMinimumRoute";
import { GraphRefusal } from "./route/GraphRefusal";
import { RefusedGraph } from "./route/RefusedGraph";
import { GraphTooLargeError } from "../../api/http";
import "./prerequisites.css";

/** The empty-graph notice text, indexed by three flags: 1 when Recommended is off, 2 when Active
 * only is on, and 4 when Inferred is off on a site that serves the inference feature. */
const EMPTY_GRAPH_TEXT: readonly UiTextKey[] = [
  "No prerequisites with these options.",
  "No prerequisites with these options. Consider turning Recommended on.",
  "No prerequisites with these options. Consider turning Active only off.",
  "No prerequisites with these options. Consider turning Recommended on or Active only off.",
  "No prerequisites with these options. Consider turning Inferred on.",
  "No prerequisites with these options. Consider turning Recommended on or Inferred on.",
  "No prerequisites with these options. Consider turning Active only off or Inferred on.",
  "No prerequisites with these options. Consider turning Recommended on, Active only off or Inferred on.",
];

/** Render the Prerequisites tab controls, its root picker and its graph. */
export function PrerequisitesPane() {
  const { value: rootId } = useProfileSelector(
    (state) => state.prerequisites.rootCourseId,
  );
  const { store: activityStore, value: activeOnly } = useProfileSelector(
    (state) => state.prerequisites.activeOnly,
  );
  const { store: basisStore, value: basis } = useProfileSelector(
    (state) => state.prerequisites.basis,
  );
  const { store: recommendedStore, value: includeRecommended } =
    useProfileSelector((state) => state.prerequisites.includeRecommended);
  const { store: inferredStore, value: includeInferred } = useProfileSelector(
    (state) => state.prerequisites.includeInferred,
  );
  const { language, t, tn } = useWording();
  const { inference_enabled } = useWebFeatures();
  const phone = useMediaQuery(PHONE_CONTENT_QUERY);
  const { courses: roots, error: rootError } = useCourseSummaries(
    rootId ? [rootId] : [],
  );
  const isPresent = useIsPresent();
  // The drawing and the route stay open while the pane slides out.
  const inputs = usePrerequisiteInputs(isPresent);
  const {
    report,
    loading: graphLoading,
    error,
    ready,
  } = usePrerequisiteReport(inputs);
  const notice = useNotice();
  // A drawing with only its root has no prerequisite paths, which reads as a failed load. The
  // notice waits for the settled drawing, so a loading gap keeps a persistent notice in place
  // instead of dismissing it and showing it again at another stack position.
  const emptyGraph =
    ready &&
    report?.drawing.allowed === true &&
    report.drawing.edge_count === 0;
  // One notice sentence per combination of the settings that could keep a prerequisite out of the
  // drawing, so the hint only suggests a change that is available and not already made.
  const emptyGraphText =
    EMPTY_GRAPH_TEXT[
      (includeRecommended ? 0 : 1) |
        (activeOnly ? 2 : 0) |
        (inference_enabled && !includeInferred ? 4 : 0)
    ];
  useEffect(() => {
    if (error instanceof GraphTooLargeError) {
      notice.dismiss("prerequisite graph empty");
      return;
    }
    // A missing report or an unsettled drawing keeps the current notice in place through the gap.
    if (report === null || !ready) return;
    if (!emptyGraph) {
      notice.dismiss("prerequisite graph empty");
      return;
    }
    notice.show(
      (displayLanguage) => uiText(displayLanguage, emptyGraphText),
      undefined,
      { key: "prerequisite graph empty", persistent: true },
    );
  }, [emptyGraph, emptyGraphText, error, notice, ready, report]);
  const route = useMinimumRoute(inputs, report, ready);
  const nodeStates = useMemo(
    () =>
      report && inputs.request
        ? evaluateGraphNodeStates(report, inputs.request)
        : { states: [], uses_assumed_credits: false },
    [report, inputs.key],
  );
  const summary = useMemo(
    () =>
      report && route.result
        ? buildRouteSummary(report, route.result, language)
        : null,
    [report, route.result, language],
  );
  const { runAction, error: actionError } = useAction();
  const [rootOpen, setRootOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  useEffect(() => {
    // A width change closes the sheet without focusing its hidden trigger.
    if (!phone) setOptionsOpen(false);
  }, [phone]);
  const recenter = useRef<(() => void) | null>(null);
  const graphTooLarge = error instanceof GraphTooLargeError;
  const optionsTrigger = useRef<HTMLButtonElement>(null);
  const closeRoot = useCallback(() => setRootOpen(false), []);
  const closeOptions = useCallback((reason: "dismiss" | "leave") => {
    setOptionsOpen(false);
    if (reason === "dismiss") optionsTrigger.current?.focus();
  }, []);
  const root = roots[0];
  const ignoredNotes = report ? ignoredPartNotes(report, language) : [];
  const help: readonly HelpSection[] = [
    {
      heading: (
        <HelpLink href="/docs/guide-prerequisites#graph-options">
          {t("Options")}
        </HelpLink>
      ),
      body: (
        <>
          <p>
            {tn(
              "Choose which courses count as covered: only {link}, or every selected course, including completed ones. Covered courses add no new credits to the route.",
              {
                link: (
                  <HelpLink href="/docs/guide-prerequisites#graph-options">
                    {t("completed courses")}
                  </HelpLink>
                ),
              },
            )}
          </p>
          <p>
            {t(
              "Also shows recommended prerequisites and includes them in the minimum route.",
            )}
          </p>
          <p>
            {t(
              "Leaves inactive courses out of the graph and the route. Selected or completed inactive courses and the opened root are shown. Turn it off to include other inactive courses. The course picker uses this same setting.",
            )}
          </p>
          {inference_enabled && (
            <p>
              {t(
                "Adds prerequisites found by analysis of teaching text, separately from the university's official requirements.",
              )}{" "}
              {tn(
                "A course is marked {link} only when no official occurrence reaches it. A connection is dashed only when all its relationships are inferred.",
                {
                  link: (
                    <HelpLink href="/docs/guide-prerequisites#official-and-inferred-prerequisites">
                      {t("inferred (marked)")}
                    </HelpLink>
                  ),
                },
              )}{" "}
              {tn("The {link} describe the evidence and its limits.", {
                link: (
                  <HelpLink href="/docs/inference-experiments#limitations">
                    {t("inference experiments")}
                  </HelpLink>
                ),
              })}
            </p>
          )}
        </>
      ),
    },
    {
      heading: (
        <HelpLink href="/docs/guide-prerequisites#find-the-minimum-route">
          {t("Find minimum route")}
        </HelpLink>
      ),
      body: t(
        "Calculates a temporary route with the fewest new credits beyond your basis. A shared course counts once. The result states whether it is exact, approximate or unresolved, or whether a route cannot be found. Changing the root, options, courses or graph marks, or leaving this tab, clears the shown route. Use Clear minimum route to return to the plain graph.",
      ),
    },
    {
      heading: (
        <HelpLink href="/docs/guide-prerequisites#read-the-drawing">
          {t("Graph")}
        </HelpLink>
      ),
      body: (
        <>
          <p>
            {t(
              "AND requires every branch. OR requires one alternative. A requirement that cannot be resolved shows one box with its reason. Complete marks a course completed across the app. A completion mark on a module box applies to that module requirement instead. Exclude blocks routes through the marked course or module.",
            )}
          </p>
          {ignoredNotes.length > 0 && (
            <p>
              {t(
                "The study guide includes these parts and the drawing leaves them out. Each part is listed with the module the report names, or with the opened course when the report names no module.",
              )}
              {ignoredNotes.map((note) => (
                <Fragment key={note.diagnosticId}>
                  <br />
                  {t("{kind}: {location}", {
                    kind: note.kind,
                    location: note.location,
                  })}
                </Fragment>
              ))}
            </p>
          )}
          <p>
            {t(
              "The study guide has no version of the module for the requested year, so the earliest later version is used, or the latest earlier version when there is none. The tag on the module box shows the academic year of that version.",
            )}
          </p>
        </>
      ),
    },
  ];
  const inferredToggle = inference_enabled ? (
    <ToggleChip
      label={t("Inferred")}
      on={includeInferred}
      onChange={(value) =>
        runAction(() => setIncludeInferred(inferredStore, value))
      }
    />
  ) : null;
  const activityToggle = (
    <ActivitySwitch
      activeOnly={activeOnly}
      onChange={(value) =>
        runAction(() => setPrerequisitesActiveOnly(activityStore, value))
      }
    />
  );
  const basisSwitch = (
    <OptionSwitch
      labels={[t("Completed (basis)"), t("Selected (basis)")]}
      selectedIndex={basis === "completed" ? 0 : 1}
      onChange={(index) =>
        runAction(() =>
          setPrerequisitesBasis(
            basisStore,
            index === 0 ? "completed" : "selected",
          ),
        )
      }
      ariaLabel={t("Route basis")}
      title={phone ? undefined : t("Counts as covered")}
    />
  );
  const recommendedToggle = (
    <ToggleChip
      label={t("Recommended")}
      on={includeRecommended}
      onChange={(value) =>
        runAction(() => setIncludeRecommended(recommendedStore, value))
      }
    />
  );
  const controls = (
    <div className="prereq-controls">
      {phone && root && (
        <button
          className="root-choice"
          type="button"
          onClick={() => {
            setOptionsOpen(false);
            setRootOpen(true);
          }}
        >
          <span className="root-choice-code">{root.code}</span>
          <span className="root-choice-name">{courseName(root, language)}</span>
          {SWAP_ICON}
        </button>
      )}
      {phone ? (
        <>
          <div className="phone-option">
            <span className="phone-option-title">{t("Basis")}</span>
            {basisSwitch}
          </div>
          <div className="phone-option">
            <span className="phone-option-title">{t("Show")}</span>
            <div className="phone-option-toggles">
              {recommendedToggle}
              {inferredToggle}
              {activityToggle}
            </div>
          </div>
        </>
      ) : (
        <>
          {basisSwitch}
          {recommendedToggle}
          {activityToggle}
          {inferredToggle}
        </>
      )}
      <HelpTip sections={help} />
      {!phone && (
        <div className="root-chip">
          {root && (
            <b title={`${root.code} ${courseName(root, language)}`}>
              {root.code} {courseName(root, language)}
            </b>
          )}
          <button
            className="pill-btn"
            type="button"
            onClick={() => {
              setOptionsOpen(false);
              setRootOpen(true);
            }}
          >
            {t("Change")}
          </button>
          {rootId && (
            <button
              className="pill-btn root-recenter"
              type="button"
              onClick={() => {
                if (!graphTooLarge && report?.drawing.allowed)
                  recenter.current?.();
              }}
              disabled={report?.drawing.allowed === false || graphTooLarge}
            >
              {t("Recenter")}
            </button>
          )}
        </div>
      )}
    </div>
  );
  return (
    <main
      className="pane-content prereq-pane"
      role="tabpanel"
      aria-label={t("Prerequisites")}
    >
      {!phone && controls}
      {actionError && <ErrorNotice error={actionError} language={language} />}
      {rootError && <ErrorNotice error={rootError} language={language} />}
      <PhoneSheet
        open={phone && optionsOpen}
        title={t("Graph options")}
        onClose={closeOptions}
      >
        {controls}
      </PhoneSheet>
      <div className="prereq-stage">
        {phone && rootId && (
          <div className="prereq-phone-head">
            <button
              ref={optionsTrigger}
              className="phone-options-trigger graph-options-trigger"
              type="button"
              aria-label={t("Graph options")}
              onClick={() => setOptionsOpen(true)}
            >
              {root?.code}
              {SLIDERS_ICON}
            </button>
          </div>
        )}
        {!rootId ? (
          <div className="prereq-empty">
            <p>{t("Pick a course to open its prerequisite graph.")}</p>
            <button
              className="pill-btn"
              type="button"
              onClick={() => setRootOpen(true)}
            >
              {t("Choose course")}
            </button>
          </div>
        ) : graphLoading && !report ? (
          <div
            className="graph-skeleton"
            aria-label={t("Loading prerequisite graph")}
          >
            {Array.from({ length: 8 }, (_, index) => (
              <i key={index} />
            ))}
          </div>
        ) : error instanceof GraphTooLargeError ? (
          <div className="graph-stage">
            <GraphRefusal />
          </div>
        ) : error ? (
          <ErrorNotice error={error} language={language} />
        ) : report ? (
          report.drawing.allowed ? (
            <PrerequisiteGraph
              report={report}
              nodeStates={nodeStates.states}
              recenterRef={recenter}
              route={route}
              summary={summary}
              graphLoading={graphLoading || !ready}
            />
          ) : (
            <RefusedGraph
              report={report}
              route={route}
              summary={summary}
              graphLoading={graphLoading || !ready}
            />
          )
        ) : null}
        {report && summary === null && nodeStates.uses_assumed_credits && (
          <p className="assumed-note pane-assumed-note">
            {t("Assumed credits used")}
          </p>
        )}
        <RootBox open={rootOpen} onClose={closeRoot} />
      </div>
    </main>
  );
}
