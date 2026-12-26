/** Persisted controls for choosing Discover's report, scope and calculation basis. */
import { Fragment } from "react";
import type { DiscoverState } from "./state";
import { DISCOVERY_SELECTED_FILTERS } from "./state";
import { OptionSwitch } from "../../shared/OptionSwitch";
import { ActivitySwitch } from "../../shared/ActivitySwitch";
import { HelpLink, HelpTip } from "../../shared/HelpTip";
import { ModuleTypeSwitch } from "../../shared/module/ModuleTypeSwitch";
import { MODULE_TYPE_CHOICE_ORDER } from "../../shared/module/typeLabels";
import { useWording } from "../../shared/useWording";
import type { UiTextKey } from "../../shared/wording";
import { useWebFeatures } from "../../app/useWebFeatures";
import { showPhoneTabs } from "../../shared/phoneTabs";
import { DiscoverBasisSwitch } from "./DiscoverBasisSwitch";

/** Render the available discovery report tabs. */
export function DiscoverListTabs({
  options,
  onChange,
}: {
  options: DiscoverState;
  onChange: (patch: Partial<DiscoverState>) => void;
}) {
  const { t } = useWording();
  const { embeddings_enabled, prerequisites_enabled } = useWebFeatures();
  const lists: (readonly [DiscoverState["list"], UiTextKey])[] = [];
  if (embeddings_enabled)
    lists.push(
      ["recommended", "Recommended courses"],
      ["recommended_modules", "Recommended modules"],
    );
  if (prerequisites_enabled) lists.push(["next", "Next courses"]);
  return (
    <div
      className="discover-tabs"
      role="tablist"
      aria-label={t("Discovery list")}
    >
      {lists.map(([value, labelKey]) => (
        <button
          key={value}
          type="button"
          role="tab"
          aria-selected={options.list === value}
          className={`discover-tab${options.list === value ? " on" : ""}`}
          onClick={() => {
            if (value !== options.list) {
              onChange({ list: value });
              showPhoneTabs();
            }
          }}
        >
          {t(labelKey)}
        </button>
      ))}
    </div>
  );
}

/** Render discovery scope, basis and report controls. */
export function DiscoverControls({
  options,
  onChange,
  showTabs = true,
  phone = false,
}: {
  options: DiscoverState;
  onChange: (patch: Partial<DiscoverState>) => void;
  showTabs?: boolean;
  /** Render the phone sheet's titled, centered groups. */
  phone?: boolean;
}) {
  const { t, tn } = useWording();
  const { inference_enabled } = useWebFeatures();
  const modulesList = options.list === "recommended_modules";
  const modeNames = phone
    ? { all: t("All (phone)"), partial: t("Partly (phone)") }
    : { all: t("All covered (mode)"), partial: t("Partly covered (mode)") };
  const modeHelp = (
    <p>
      {tn(
        "{link} lists courses whose prerequisite requirements your basis satisfies.",
        {
          link: (
            <HelpLink href="/docs/guide-discover#coverage-and-activity">
              {modeNames.all}
            </HelpLink>
          ),
        },
      )}{" "}
      {tn(
        "{link} lists courses with at least one covered prerequisite, including fully covered courses. It orders them by required coverage, then recommended coverage. Recommended prerequisites also take part in eligibility.",
        {
          link: (
            <HelpLink href="/docs/guide-discover#coverage-and-activity">
              {modeNames.partial}
            </HelpLink>
          ),
        },
      )}
    </p>
  );
  const sharedHelp = [
    <p key="basis">
      {tn(
        "Choose the courses used as the basis for suggestions: the courses you marked completed, every selected course, or your own list that you edit with the {link}. Select or complete courses in any tab, or add a course to the custom list.",
        {
          link: (
            <HelpLink href="/docs/guide-discover#set-the-basis">
              {t("course picker")}
            </HelpLink>
          ),
        },
      )}
    </p>,
    ...(modulesList
      ? [
          <p key="type">
            {t(
              "Shows only modules of one type: degree programme, study module or grouping module.",
            )}
          </p>,
          <p key="active-modules">
            {t(
              "Leaves out modules whose courses are all inactive. Turn it off to include them.",
            )}
          </p>,
        ]
      : [
          <p key="active-courses">
            {t(
              "Proposes only active courses. Turn it off to include inactive courses. Inactive courses in your basis still contribute to suggestions.",
            )}
          </p>,
        ]),
  ];
  const marksHelp = [
    ...(inference_enabled
      ? [
          {
            term: t("inferred"),
            text: tn(
              "Inferred prerequisites or equivalence groups are what bring this course onto the list. They are analysis, not official requirements. The {link} explain the evidence and its limits.",
              {
                link: (
                  <HelpLink href="/docs/inference-experiments#limitations">
                    {t("inference experiments")}
                  </HelpLink>
                ),
              },
            ),
          },
        ]
      : []),
    {
      term: t("selected"),
      text: t("In the profile's selection, not completed."),
    },
    {
      term: t("completed"),
      text: t("Marked completed and also selected."),
    },
  ];
  const courseSimilarityHelp = t(
    "Measures how close the course's content and learning outcomes are to the subject profile formed from your basis. It is a similarity score, not prerequisite coverage or official equivalence. The list leaves out courses that closely duplicate a basis course. A note identifies derived translations used in the comparison.",
  );
  const moduleSimilarityHelp = t(
    "Measures how close the module's stored vector is to the subject profile formed from your basis. The module vector is the median-pruned mean of its member courses' teaching-text vectors. It is a similarity score, not coverage or equivalence.",
  );
  const modeSwitch =
    options.list === "next" ? (
      <OptionSwitch
        labels={[modeNames.all, modeNames.partial]}
        selectedIndex={options.mode === "all" ? 0 : 1}
        onChange={(index) =>
          onChange({ mode: index === 0 ? "all" : "at_least_one" })
        }
        ariaLabel={t("Prerequisite mode")}
      />
    ) : null;
  const typeSwitch = modulesList ? (
    <ModuleTypeSwitch
      types={MODULE_TYPE_CHOICE_ORDER}
      value={options.moduleType}
      onChange={(moduleType) => onChange({ moduleType })}
      showLabel={phone}
      phone={phone}
    />
  ) : null;
  const activitySwitch = (
    <ActivitySwitch
      activeOnly={options.activeOnly}
      onChange={(activeOnly) => onChange({ activeOnly })}
    />
  );
  const selectedFilterSwitch = !modulesList ? (
    <OptionSwitch
      labels={[
        t(phone ? "Any (phone)" : "Any"),
        t("Selected"),
        t("Not selected"),
      ]}
      selectedIndex={DISCOVERY_SELECTED_FILTERS.indexOf(options.selectedFilter)}
      onChange={(index) =>
        onChange({ selectedFilter: DISCOVERY_SELECTED_FILTERS[index] })
      }
      ariaLabel={t("Selected filter")}
    />
  ) : null;
  return (
    <>
      {showTabs && <DiscoverListTabs options={options} onChange={onChange} />}
      <div className="discover-controls">
        {phone ? (
          <>
            {modeSwitch && (
              <div className="phone-option">
                <span className="phone-option-title">
                  {t("Prerequisites covered")}
                </span>
                {modeSwitch}
              </div>
            )}
            <div className="phone-option">
              <span className="phone-option-title">{t("Basis")}</span>
              <DiscoverBasisSwitch
                basis={options.basis}
                onChange={(basis) => onChange({ basis })}
              />
            </div>
            {typeSwitch}
            <div className="phone-option">
              <span className="phone-option-title">{t("Show")}</span>
              <div className="phone-option-toggles">
                {selectedFilterSwitch}
                {activitySwitch}
              </div>
            </div>
          </>
        ) : (
          <>
            <span className="eyebrow">{t("Filters")}</span>
            {modeSwitch}
            {selectedFilterSwitch}
            {typeSwitch}
            {activitySwitch}
          </>
        )}
        <HelpTip
          sections={[
            {
              heading: (
                <HelpLink href="/docs/guide-discover#coverage-and-activity">
                  {t("Options")}
                </HelpLink>
              ),
              body: (
                <>
                  {options.list === "next" && modeHelp}
                  {sharedHelp}
                </>
              ),
            },
            options.list === "next"
              ? {
                  heading: (
                    <HelpLink href="/docs/next-courses#coverage-and-the-inferred-dependence-mark">
                      {t("Required / Recommended")}
                    </HelpLink>
                  ),
                  body: (
                    <p>
                      {t(
                        "Each percentage shows how much of the best-covered prerequisite option your basis covers in that category. A category without course prerequisites has no meter. {all} shows no meters, because satisfying a choice can require fewer than all its alternatives.",
                        {
                          all: modeNames.all,
                          // A Finnish compound after a name of two words takes a space before its hyphen.
                          gap: phone ? "" : " ",
                        },
                      )}{" "}
                      {t(
                        inference_enabled
                          ? "Official and inferred prerequisites both count."
                          : "Only official prerequisites count.",
                      )}
                    </p>
                  ),
                }
              : {
                  heading: (
                    <HelpLink
                      href={
                        modulesList
                          ? "/docs/recommendations#recommended-modules"
                          : "/docs/recommendations#relatedness-to-the-trimmed-basis-vector"
                      }
                    >
                      {t("Similarity")}
                    </HelpLink>
                  ),
                  body: (
                    <p>
                      {modulesList
                        ? moduleSimilarityHelp
                        : courseSimilarityHelp}
                    </p>
                  ),
                },
            ...(modulesList
              ? []
              : [
                  {
                    heading: (
                      <HelpLink href="/docs/guide-discover#coverage-and-activity">
                        {t("Marks")}
                      </HelpLink>
                    ),
                    body: (
                      <>
                        {marksHelp.map((entry, index) => (
                          <Fragment key={index}>
                            <p className="help-tag-row">
                              <span className="help-tag">{entry.term}</span>
                            </p>
                            <p>{entry.text}</p>
                          </Fragment>
                        ))}
                      </>
                    ),
                  },
                ]),
          ]}
        />
      </div>
    </>
  );
}
