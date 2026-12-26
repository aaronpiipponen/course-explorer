/** The fixed filter list of one Search side, shared by the desktop panel and the phone sheet. */
import { AnimatePresence, motion } from "framer-motion";
import type { CatalogueFilterOptions } from "../../api/types";
import { ErrorNotice } from "../../shared/ErrorNotice";
import { FilterDropdown } from "../../shared/FilterDropdown";
import { ToggleChip } from "../../shared/ToggleChip";
import { OptionSwitch } from "../../shared/OptionSwitch";
import { ModuleTypeSwitch } from "../../shared/module/ModuleTypeSwitch";
import { PHONE_RISE_EASE, SWITCH_SECONDS } from "../../shared/phoneMotion";
import { useMediaQuery } from "../../shared/useMediaQuery";
import { useReducedMotion } from "../../shared/useReducedMotion";
import { useWording } from "../../shared/useWording";
import { PHONE_CONTENT_QUERY } from "../../shared/viewport";
import { CreditFilterCell } from "./CreditFilterCell";
import type {
  CreditBounds,
  PrerequisitesCovered,
  SearchFilters,
} from "./filters";
import type { SearchSide } from "./state";

/** The coverage answers in the order the Prerequisites covered switch shows them. */
const PREREQUISITE_COVERAGE: readonly PrerequisitesCovered[] = [
  "any",
  "partly",
  "all",
];

/**
 * Render one side's filter list over its stored values and the served option data.
 *
 * An option-backed control renders only while its own option data exists. A stored value outside
 * the options still shows and applies. The panel carries no filter search box.
 */
export function FilterPanel({
  side,
  filters,
  activeOnly,
  options,
  creditBounds,
  optionsLoading,
  optionsError,
  prerequisitesEnabled,
  coverageLoading,
  onFiltersPreview,
  onFiltersChange,
  onActiveOnlyChange,
}: {
  side: SearchSide;
  filters: SearchFilters;
  activeOnly: boolean;
  options: CatalogueFilterOptions | null;
  /** The showing side's Credits track ends, or null while the side states no credit range. */
  creditBounds: CreditBounds | null;
  optionsLoading: boolean;
  optionsError: Error | null;
  prerequisitesEnabled: boolean;
  coverageLoading: boolean;
  /** Reports a credit slider's pair while a handle moves, without storing it. */
  onFiltersPreview: (patch: Partial<SearchFilters>) => void;
  onFiltersChange: (patch: Partial<SearchFilters>) => void;
  onActiveOnlyChange: (activeOnly: boolean) => void;
}) {
  const { language, t } = useWording();
  const phone = useMediaQuery(PHONE_CONTENT_QUERY);
  const reducedMotion = useReducedMotion();
  const motionTiming = {
    duration: reducedMotion ? 0 : SWITCH_SECONDS,
    ease: PHONE_RISE_EASE,
  };
  const yearOptions = (years: readonly number[]) =>
    phone
      ? [
          ...years
            .map((year) => ({ value: String(year), label: String(year) }))
            .reverse(),
          { value: "", label: t("Any (phone)") },
        ]
      : [
          { value: "", label: t("Any") },
          ...years.map((year) => ({
            value: String(year),
            label: String(year),
          })),
        ];
  const courseYears = options ? [...options.course_academic_years] : [];
  if (
    options !== null &&
    filters.courseAcademicYear !== null &&
    !courseYears.includes(filters.courseAcademicYear)
  )
    courseYears.push(filters.courseAcademicYear);
  courseYears.sort((left, right) => right - left);
  const moduleYears = new Set<number>(options?.module_academic_years ?? []);
  if (options !== null) moduleYears.add(options.academic_year_start);
  if (filters.moduleAcademicYear !== null)
    moduleYears.add(filters.moduleAcademicYear);
  const sortedModuleYears = [...moduleYears].sort(
    (left, right) => right - left,
  );
  const moduleTypes = [...(options?.module_types ?? [])];
  if (filters.moduleType !== null && !moduleTypes.includes(filters.moduleType))
    moduleTypes.push(filters.moduleType);
  const waiting = optionsLoading && options === null;
  const waitingCell = (className: string, label: string) => (
    <div
      className={`filter-cell filter-cell-waiting ${className}`}
      aria-hidden="true"
    >
      <span className="filter-cell-label">{label}</span>
      <span className="filter-skeleton-bar" />
    </div>
  );
  return (
    <section
      className="filter-panel"
      aria-label={t("Filters")}
      aria-busy={waiting}
    >
      {optionsLoading && (
        <p className="filter-status filter-status-loading" role="status">
          {t("Loading filter options…")}
        </p>
      )}
      {optionsError && <ErrorNotice error={optionsError} language={language} />}
      <div className={`filter-list filter-list-${side}`}>
        <div className="filter-cell filter-cell-show">
          <span className="filter-cell-label">
            {t(phone ? "Hide (phone)" : "Show")}
          </span>
          <div className="filter-chips">
            {/* On a phone the Inactive chip carries the Active only flag and a highlighted chip
                hides its named courses. */}
            <ToggleChip
              label={t(phone ? "Inactive (phone)" : "Active only")}
              on={activeOnly}
              onChange={onActiveOnlyChange}
            />
            {side === "courses" && (
              <>
                <ToggleChip
                  label={t(phone ? "Completed (basis)" : "Hide completed")}
                  on={filters.hideCompleted}
                  onChange={(hideCompleted) =>
                    onFiltersChange({ hideCompleted })
                  }
                />
                <ToggleChip
                  label={t(phone ? "Selected (basis)" : "Hide selected")}
                  on={filters.hideSelected}
                  onChange={(hideSelected) => onFiltersChange({ hideSelected })}
                />
              </>
            )}
          </div>
        </div>
        {side === "modules" ? (
          <>
            {waiting
              ? waitingCell("filter-cell-credits", t("Credits"))
              : options !== null &&
                creditBounds !== null && (
                  <CreditFilterCell
                    side="modules"
                    options={options}
                    bounds={creditBounds}
                    filters={filters}
                    onFiltersPreview={onFiltersPreview}
                    onFiltersChange={onFiltersChange}
                  />
                )}
            {waiting
              ? waitingCell("filter-cell-year", t("Academic year"))
              : options !== null && (
                  <div className="filter-cell filter-cell-year">
                    <FilterDropdown
                      label={t("Academic year")}
                      value={
                        filters.moduleAcademicYear === null
                          ? ""
                          : String(filters.moduleAcademicYear)
                      }
                      options={yearOptions(sortedModuleYears)}
                      scrollOnOpen={phone ? "bottom" : undefined}
                      onChange={(value) =>
                        onFiltersChange({
                          moduleAcademicYear:
                            value === "" ? null : Number(value),
                        })
                      }
                    />
                  </div>
                )}
            {waiting
              ? waitingCell("filter-cell-type", t("Type"))
              : options !== null &&
                moduleTypes.length > 0 && (
                  <div className="filter-cell filter-cell-type">
                    <ModuleTypeSwitch
                      types={moduleTypes}
                      value={filters.moduleType}
                      onChange={(moduleType) => onFiltersChange({ moduleType })}
                      anyFirst
                      phone={phone}
                    />
                  </div>
                )}
          </>
        ) : (
          <>
            {waiting
              ? waitingCell("filter-cell-credits", t("Credits"))
              : options !== null &&
                creditBounds !== null && (
                  <CreditFilterCell
                    side="courses"
                    options={options}
                    bounds={creditBounds}
                    filters={filters}
                    onFiltersPreview={onFiltersPreview}
                    onFiltersChange={onFiltersChange}
                  />
                )}
            {waiting
              ? waitingCell("filter-cell-year", t("Academic year"))
              : courseYears.length > 0 && (
                  <div className="filter-cell filter-cell-year">
                    <FilterDropdown
                      label={t("Academic year")}
                      value={
                        filters.courseAcademicYear === null
                          ? ""
                          : String(filters.courseAcademicYear)
                      }
                      scrollOnOpen={phone ? "bottom" : undefined}
                      options={yearOptions(courseYears)}
                      onChange={(value) =>
                        onFiltersChange({
                          courseAcademicYear:
                            value === "" ? null : Number(value),
                        })
                      }
                    />
                  </div>
                )}
            {prerequisitesEnabled && (
              <>
                <div className="filter-cell filter-cell-prereq">
                  <span className="filter-cell-label">
                    {t("Prerequisites covered")}
                  </span>
                  <OptionSwitch
                    labels={
                      phone
                        ? [
                            t("Any (phone)"),
                            t("Partly (phone)"),
                            t("All (phone)"),
                          ]
                        : [t("Any"), t("Partly covered"), t("All covered")]
                    }
                    selectedIndex={PREREQUISITE_COVERAGE.indexOf(
                      filters.prerequisitesCovered,
                    )}
                    onChange={(index) =>
                      onFiltersChange({
                        prerequisitesCovered: PREREQUISITE_COVERAGE[index],
                      })
                    }
                    ariaLabel={t("Prerequisites covered")}
                  />
                </div>
                <AnimatePresence initial={false}>
                  {filters.prerequisitesCovered !== "any" && (
                    <motion.div
                      key="coverage-basis"
                      className="filter-cell filter-cell-basis"
                      initial={{ opacity: 0, height: 0, marginTop: 0 }}
                      animate={{
                        opacity: 1,
                        height: "auto",
                        marginTop: phone ? 16 : 0,
                      }}
                      exit={{ opacity: 0, height: 0, marginTop: 0 }}
                      transition={motionTiming}
                      style={{ overflow: "hidden" }}
                    >
                      <span className="filter-cell-label">
                        {t("Coverage basis")}
                      </span>
                      <OptionSwitch
                        labels={[t("Completed (basis)"), t("Selected (basis)")]}
                        selectedIndex={
                          filters.prerequisitesBasis === "completed" ? 0 : 1
                        }
                        onChange={(index) =>
                          onFiltersChange({
                            prerequisitesBasis:
                              index === 0 ? "completed" : "selected",
                          })
                        }
                        ariaLabel={t("Coverage basis")}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </>
            )}
          </>
        )}
      </div>
      <AnimatePresence>
        {coverageLoading && (
          <motion.p
            key="coverage-loading"
            className="filter-status"
            role="status"
            initial={{ opacity: 0, height: 0, marginTop: 0 }}
            animate={{
              opacity: 1,
              height: "auto",
              marginTop: 12,
              transition: { ...motionTiming, delay: SWITCH_SECONDS },
            }}
            exit={{ opacity: 0, height: 0, marginTop: 0 }}
            transition={motionTiming}
            style={{ overflow: "hidden" }}
          >
            {t("Checking prerequisite coverage…")}
          </motion.p>
        )}
      </AnimatePresence>
    </section>
  );
}
