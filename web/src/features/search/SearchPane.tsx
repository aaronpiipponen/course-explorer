/** Search tab composition over profile-owned controls and transient real reports. */
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { PrerequisitesCoveredRequest } from "../../api/types";
import {
  setSearchActiveOnly,
  setSearchFilters,
  setSearchQuery,
  setSearchSide,
} from "./actions";
import { useProfileSelector } from "../../state/useProfileSelector";
import { useWebFeatures } from "../../app/useWebFeatures";
import { useAction } from "../../shared/useAction";
import { Disclosure } from "../../shared/Disclosure";
import { ErrorNotice } from "../../shared/ErrorNotice";
import { HelpLink, HelpTip, type HelpSection } from "../../shared/HelpTip";
import { PhoneSheet } from "../../shared/PhoneSheet";
import { OptionSwitch } from "../../shared/OptionSwitch";
import { useCatalogueFiltersRead } from "../../shared/course/useCatalogueFiltersRead";
import { useMediaQuery } from "../../shared/useMediaQuery";
import { PHONE_CONTENT_QUERY } from "../../shared/viewport";
import { useWording } from "../../shared/useWording";
import { showPhoneTabs } from "../../shared/phoneTabs";
import { searchMethodLabel } from "../../shared/wording";
import { ModuleStructureHost } from "../structure/ModuleStructureHost";
import { FilterButton } from "./FilterButton";
import { FilterPanel } from "./FilterPanel";
import {
  activeFilterCount,
  catalogueCreditBounds,
  clampSearchCredits,
  filterSearchReport,
  narrowingFilterKeys,
  searchCreditBounds,
  type SearchFilters,
} from "./filters";
import { SearchBar } from "./SearchBar";
import { SearchCount } from "./SearchCount";
import { SearchResults } from "./SearchResults";
import { useSearchSession } from "./SearchSession";
import { usePrerequisitesCoverage } from "./usePrerequisitesCoverage";

/**
 * Render the Search tab over the profile's query, activity scope, filters and showing side, and the
 * two transient reports its session holds.
 */
export function SearchPane() {
  const { store, value: query } = useProfileSelector(
    (state) => state.search.query,
  );
  const { value: activeOnly } = useProfileSelector(
    (state) => state.search.activeOnly,
  );
  const { value: side } = useProfileSelector((state) => state.search.side);
  const { value: filters } = useProfileSelector(
    (state) => state.search.filters,
  );
  const { value: selected } = useProfileSelector(
    (state) => state.selectedCourseIds,
  );
  const { value: completed } = useProfileSelector(
    (state) => state.completedCourseIds,
  );
  const { value: language } = useProfileSelector((state) => state.language);
  const { runAction, error } = useAction();
  const { t, tn } = useWording();
  const { embeddings_enabled, inference_enabled, prerequisites_enabled } =
    useWebFeatures();
  const search = useSearchSession();
  const [tabPane, setTabPane] = useState<HTMLElement | null>(null);
  const [resultsScroller, setResultsScroller] = useState<HTMLElement | null>(
    null,
  );
  const [structureWanted, setStructureWanted] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterTrigger = useRef<HTMLButtonElement>(null);
  const wantStructure = useCallback(() => setStructureWanted(true), []);
  const paneRef = useCallback(
    (element: HTMLElement | null) =>
      setTabPane(element?.closest<HTMLElement>(".tab-pane") ?? null),
    [],
  );
  const resultsRef = useCallback(
    (element: HTMLDivElement | null) => setResultsScroller(element),
    [],
  );
  const phone = useMediaQuery(PHONE_CONTENT_QUERY);
  useEffect(() => {
    if (!phone) setFiltersOpen(false);
  }, [phone]);
  const closeFilters = useCallback((reason: "dismiss" | "leave") => {
    setFiltersOpen(false);
    if (reason === "dismiss") filterTrigger.current?.focus();
  }, []);
  const scrollElement = phone ? resultsScroller : tabPane;
  const idle = !search.report && !search.loading && !search.error && !error;
  const {
    options,
    loading: catalogueLoading,
    error: catalogueError,
    // The small filter report supplies the bounds and is read as soon as the tab opens, so opening
    // the panel does not start the fetch and a cached report shows its controls on the first frame.
  } = useCatalogueFiltersRead(true);
  // A credit slider's pair is previewed here while its handle moves, so the results follow it,
  // and the stored filters change once when the handle is released.
  const [preview, setPreview] = useState<Partial<SearchFilters> | null>(null);
  // A preview that was never released drops with its panel, so the list shows the stored filters.
  useEffect(() => {
    if (!filtersOpen) setPreview(null);
  }, [filtersOpen]);
  const baseFilters = useMemo(
    () =>
      prerequisites_enabled
        ? filters
        : { ...filters, prerequisitesCovered: "any" as const },
    [filters, prerequisites_enabled],
  );
  const moduleYear = filters.moduleAcademicYear;
  const coverageRequest = useMemo<PrerequisitesCoveredRequest | null>(() => {
    if (
      search.report?.side !== "courses" ||
      baseFilters.prerequisitesCovered === "any"
    )
      return null;
    return {
      selected_courses: selected,
      completed_courses: completed,
      basis: baseFilters.prerequisitesBasis,
      mode:
        baseFilters.prerequisitesCovered === "partly" ? "at_least_one" : "all",
      include_inferred: inference_enabled,
      active_only: activeOnly,
    };
  }, [
    search.report?.side,
    baseFilters.prerequisitesBasis,
    baseFilters.prerequisitesCovered,
    selected,
    completed,
    inference_enabled,
    activeOnly,
  ]);
  const coverage = usePrerequisitesCoverage(coverageRequest);
  // Until the first coverage answer arrives there is no settled set, so the list keeps the rows it
  // had instead of dropping every course and drawing the survivors afresh.
  const coverageHeld =
    coverageRequest !== null && coverage.loading && coverage.groupIds === null;
  const boundsFilters = useMemo(
    () =>
      coverageHeld
        ? { ...baseFilters, prerequisitesCovered: "any" as const }
        : baseFilters,
    [baseFilters, coverageHeld],
  );
  const searchBounds = useMemo(
    () =>
      search.report === null
        ? null
        : searchCreditBounds(
            search.report,
            boundsFilters,
            { completed, selected },
            coverage.groupIds,
            moduleYear,
          ),
    [
      search.report,
      boundsFilters,
      completed,
      selected,
      coverage.groupIds,
      moduleYear,
    ],
  );
  const creditBounds = useMemo(
    () => searchBounds ?? catalogueCreditBounds(side, options),
    [searchBounds, side, options],
  );
  const creditPatch = useMemo(
    () =>
      searchBounds === null
        ? null
        : clampSearchCredits(filters, side, searchBounds),
    [filters, side, searchBounds],
  );
  const clampedFilters = useMemo(
    () => (creditPatch === null ? filters : { ...filters, ...creditPatch }),
    [filters, creditPatch],
  );
  useEffect(() => {
    if (creditPatch !== null)
      runAction(() => setSearchFilters(store, creditPatch));
  }, [creditPatch]);
  const appliedFilters = useMemo(() => {
    const base = prerequisites_enabled
      ? clampedFilters
      : { ...clampedFilters, prerequisitesCovered: "any" as const };
    return preview ? { ...base, ...preview } : base;
  }, [clampedFilters, prerequisites_enabled, preview]);
  const filteredReport = useMemo(
    () =>
      filterSearchReport(
        search.report,
        coverageHeld
          ? { ...appliedFilters, prerequisitesCovered: "any" }
          : appliedFilters,
        { completed, selected },
        coverage.groupIds,
        moduleYear,
      ),
    [
      search.report,
      appliedFilters,
      coverageHeld,
      completed,
      selected,
      coverage.groupIds,
      moduleYear,
    ],
  );
  const sideSwitch = (
    <OptionSwitch
      labels={[t("Courses"), t(phone ? "Modules" : "Modules and programmes")]}
      selectedIndex={side === "courses" ? 0 : 1}
      onChange={(index) =>
        runAction(() =>
          setSearchSide(store, index === 0 ? "courses" : "modules"),
        )
      }
      ariaLabel={t("Search target")}
    />
  );
  const narrowing = useMemo(
    () => narrowingFilterKeys(side, appliedFilters, activeOnly),
    [side, appliedFilters, activeOnly],
  );
  const filterButton = (
    <FilterButton
      open={filtersOpen}
      compact={phone}
      count={activeFilterCount(appliedFilters, activeOnly, side)}
      buttonRef={filterTrigger}
      onClick={() => setFiltersOpen((open) => !open)}
    />
  );
  const filterPanel = (
    <FilterPanel
      side={side}
      filters={clampedFilters}
      activeOnly={activeOnly}
      options={options ?? null}
      creditBounds={creditBounds}
      optionsLoading={catalogueLoading}
      optionsError={catalogueError}
      prerequisitesEnabled={prerequisites_enabled}
      coverageLoading={coverageRequest !== null && coverage.loading}
      onFiltersPreview={setPreview}
      onFiltersChange={(patch) => {
        setPreview(null);
        runAction(() => setSearchFilters(store, patch));
      }}
      onActiveOnlyChange={(value) =>
        runAction(() => setSearchActiveOnly(store, value))
      }
    />
  );
  const courseSearchModes = [
    {
      term: searchMethodLabel("exact_code", language),
      text: t(
        "Finds courses whose full code is a word in the query. Separate several codes with spaces or commas to find them together.",
      ),
    },
    {
      term: searchMethodLabel("substring", language),
      text: t(
        "Finds the text inside a course name or code, ignoring case. A code fragment such as COMP.CS finds codes containing that fragment.",
      ),
    },
    {
      term: searchMethodLabel("fuzzy_name", language),
      text: t(
        "Finds course names close to the query. A small typo or a different word order can still match.",
      ),
    },
    ...(embeddings_enabled
      ? [
          {
            term: searchMethodLabel("semantic", language),
            text: tn(
              "Matches the {link} of your query against course names, content and learning outcomes. A course can match without using the same words. Prerequisite text does not drive this match.",
              {
                link: (
                  <HelpLink href="/docs/search#semantic">
                    {t("meaning")}
                  </HelpLink>
                ),
              },
            ),
          },
        ]
      : []),
  ];
  const moduleSearchModes = [
    {
      term: searchMethodLabel("exact_code", language),
      text: t(
        "Finds modules and programmes whose full code is a word in the query. Separate several codes with spaces or commas to find them together.",
      ),
    },
    {
      term: searchMethodLabel("substring", language),
      text: t(
        "Finds the text inside a module or programme name or code, ignoring case. A code fragment such as COMP.CS finds codes containing that fragment.",
      ),
    },
    {
      term: searchMethodLabel("fuzzy_name", language),
      text: t(
        "Finds module and programme names close to the query. A small typo or a different word order can still match.",
      ),
    },
    ...(embeddings_enabled
      ? [
          {
            term: searchMethodLabel("semantic", language),
            text: tn(
              "Matches the {link} of your query against the teaching content of the module's member courses. A module can match without using the same words. Prerequisite text does not drive this match.",
              {
                link: (
                  <HelpLink href="/docs/search#semantic">
                    {t("meaning")}
                  </HelpLink>
                ),
              },
            ),
          },
        ]
      : []),
  ];
  const courseHelp: readonly HelpSection[] = [
    {
      heading: (
        <HelpLink href="/docs/guide-search#course-filters">
          {t("Active only")}
        </HelpLink>
      ),
      body: t(
        "Shows only courses that are currently active. Turn it off to include inactive courses.",
      ),
    },
    ...(prerequisites_enabled
      ? [
          {
            heading: (
              <HelpLink href="/docs/guide-search#course-filters">
                {t("Prerequisites covered")}
              </HelpLink>
            ),
            body: t(
              "Shows courses whose prerequisites your courses cover partly or fully. A course without prerequisites always shows. A course whose prerequisites cannot be identified is hidden.",
            ),
          },
        ]
      : []),
    {
      heading: (
        <HelpLink href="/docs/guide-search#the-match-methods">
          {t("Search methods")}
        </HelpLink>
      ),
      body: (
        <>
          {courseSearchModes.map((mode, index) => (
            <Fragment key={index}>
              <p className="help-tag-row">
                <span className="help-tag">{mode.term}</span>
              </p>
              <p>{mode.text}</p>
            </Fragment>
          ))}
        </>
      ),
    },
    {
      heading: (
        <HelpLink href="/docs/guide-search#reading-the-results">
          {t("Search results")}
        </HelpLink>
      ),
      body: t(
        "A course appears once with every method that matched it. Results are grouped by their first matching method. Run the search with Enter or the magnifier. Editing the text alone does not run it.",
      ),
    },
  ];
  const moduleHelp: readonly HelpSection[] = [
    {
      heading: (
        <HelpLink href="/docs/guide-search#modules-and-programmes">
          {t("Modules and programmes")}
        </HelpLink>
      ),
      body: t(
        "The Modules and programmes side finds a module by its own code, name or teaching content, never by the name or code of a course it contains. A module row opens its action menu, which lists the module's courses and its structure actions.",
      ),
    },
    {
      heading: (
        <HelpLink href="/docs/guide-search#the-match-methods">
          {t("Search methods")}
        </HelpLink>
      ),
      body: (
        <>
          {moduleSearchModes.map((mode, index) => (
            <Fragment key={index}>
              <p className="help-tag-row">
                <span className="help-tag">{mode.term}</span>
              </p>
              <p>{mode.text}</p>
            </Fragment>
          ))}
        </>
      ),
    },
    {
      heading: (
        <HelpLink href="/docs/guide-search#reading-the-results">
          {t("Search results")}
        </HelpLink>
      ),
      body: t(
        "A module or programme appears once with every method that matched it. Results are grouped by their first matching method. Run the search with Enter or the magnifier. Editing the text alone does not run it.",
      ),
    },
  ];
  const count = filteredReport ? filteredReport.report.results.length : 0;
  const noun =
    side === "courses"
      ? t(count === 1 ? "course" : "courses")
      : t(count === 1 ? "module or programme" : "modules and programmes");
  const searchBar = (
    <SearchBar
      query={query}
      loading={search.loading}
      phone={phone}
      aside={phone ? undefined : filterButton}
      onQueryChange={(query) => runAction(() => setSearchQuery(store, query))}
      onSubmit={() => {
        showPhoneTabs();
        search.submit();
      }}
    />
  );
  return (
    <div
      className={`pane-content search-pane${phone && idle ? " search-idle" : ""}`}
      role="tabpanel"
      aria-label={t("Search")}
      ref={paneRef}
    >
      {phone ? (
        <div className="search-row">
          {searchBar}
          <div className="search-secondary">
            {sideSwitch}
            {filterButton}
            <HelpTip sections={side === "courses" ? courseHelp : moduleHelp} />
            {filteredReport && (
              <span className="search-count">
                <SearchCount count={count} noun={noun} />
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="search-row search-row-grid">
          {searchBar}
          <div className="search-secondary">
            <HelpTip sections={side === "courses" ? courseHelp : moduleHelp} />
          </div>
          <Disclosure open={filtersOpen}>{filterPanel}</Disclosure>
          <div className="search-modes">{sideSwitch}</div>
        </div>
      )}
      <div className="search-results-scroll" ref={resultsRef}>
        {error && <ErrorNotice error={error} language={language} />}
        {search.error && (
          <ErrorNotice error={search.error} language={language} />
        )}
        {coverage.error && (
          <ErrorNotice error={coverage.error} language={language} />
        )}
        <ModuleStructureHost wanted={structureWanted}>
          <SearchResults
            report={coverage.error ? null : filteredReport}
            answer={search.report}
            loading={search.loading}
            scrollElement={scrollElement}
            narrowing={narrowing}
            onModuleMenuOpen={wantStructure}
          />
        </ModuleStructureHost>
      </div>
      {phone && (
        <PhoneSheet
          open={filtersOpen}
          title={t("Search options")}
          onClose={closeFilters}
        >
          {filterPanel}
        </PhoneSheet>
      )}
    </div>
  );
}
