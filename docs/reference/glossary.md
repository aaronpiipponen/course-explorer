# Glossary

This glossary defines the terms the documentation uses, from course planning to operations and development.

Each entry gives a short definition and links to the section that explains the term.

## Courses and the catalogue

| Term | Meaning |
|---|---|
| Course | One course as the app shows it, with one canonical identity shared by all of its official versions. [Data model](/docs/backend/catalogue/data-model.md#official-catalogue) |
| Course version | One exact official version of a course, as published for one curriculum period. [Representative versions and activity](/docs/backend/catalogue/representative-versions.md#one-representative-per-course) |
| Representative version | The one course version chosen to stand for a course, by a fixed preference from its stored versions. [Representative versions and activity](/docs/backend/catalogue/representative-versions.md#choosing-the-representative) |
| Curriculum period | One official academic period with a starting academic year. A course version and a module version each carry zero or more curriculum periods. [Data model](/docs/backend/catalogue/data-model.md#official-catalogue) |
| Activity window | The number of academic years inside which a listed version makes its course active. [Representative versions and activity](/docs/backend/catalogue/representative-versions.md#activity-and-the-window) |
| Active course | A course with a version listed inside the activity window, labeled **active**. [Representative versions and activity](/docs/backend/catalogue/representative-versions.md#activity-and-the-window) |
| Inactive course | A course with no version listed inside the activity window, labeled **inactive**. [Representative versions and activity](/docs/backend/catalogue/representative-versions.md#activity-and-the-window) |
| Module | A degree programme, study module, or other official grouping of courses, shared by all of its official versions. [Data model](/docs/backend/catalogue/data-model.md#official-catalogue) |
| Module version | One exact official version of a module, with its type, target credits, validity, and rule tree. [Data model](/docs/backend/catalogue/data-model.md#official-catalogue) |
| Module version policy | The rule that chooses which version of a module stands for one academic year. A module with no version for that year uses its earliest later version, or its latest earlier version when none is later. [Representative versions and activity](/docs/backend/catalogue/representative-versions.md#modules-for-an-academic-year) |
| Credits | The credit range of a course version, or the target credits of a module version. A course version with no official minimum credit reads **Credits unknown**, and the app abbreviates credits as **cr**. [Data model](/docs/backend/catalogue/data-model.md#official-catalogue) |
| Official data | Data as the university publishes it in the public curriculum source. [System boundaries](/docs/architecture/boundaries.md#official-and-inferred-data-apart) |
| Teaching text | The name, content, and learning outcomes text of a course version. [Teaching text and effective text](/docs/backend/text-and-vectors/teaching-text.md#teaching-text-and-its-languages) |
| Official text | Teaching text as the university publishes it, stored per version, field, and official language, and always taking precedence over a translation. [Teaching text and effective text](/docs/backend/text-and-vectors/teaching-text.md#official-text-translation-and-effective-text) |
| Cell | One text field of one course or module version in one language, such as the Finnish content of a course version. [Teaching text and effective text](/docs/backend/text-and-vectors/teaching-text.md#how-one-cell-resolves) |
| Display fallback | The ordered official languages one interface language tries, in turn, when it selects a displayed summary name. [Data model](/docs/backend/catalogue/data-model.md#teaching-text) |
| Displayed summary name | The first nonblank exact official name value in an interface language's display fallback order, as a projection for display. [Data model](/docs/backend/catalogue/data-model.md#teaching-text) |
| Translation | A translated teaching text field, stored apart from the official text with its source language and source hash. [Teaching text and effective text](/docs/backend/text-and-vectors/teaching-text.md#official-text-translation-and-effective-text) |
| Accepted translation | A translation whose target and source language pair the translation priority map lists. [Teaching text and effective text](/docs/backend/text-and-vectors/teaching-text.md#official-text-translation-and-effective-text) |
| Stale translation | An accepted translation whose recorded source text hash differs from the hash of the current official source text. It is reported and never used. [Teaching text and effective text](/docs/backend/text-and-vectors/teaching-text.md#official-text-translation-and-effective-text) |
| Effective text | The teaching text used for one field and language: the official text when it exists, otherwise an accepted translation that is not stale. [Teaching text and effective text](/docs/backend/text-and-vectors/teaching-text.md#official-text-translation-and-effective-text) |
| Name-only course | A course whose representative version has an effective name but no effective content or learning outcomes in any configured official language. [Teaching text and effective text](/docs/backend/text-and-vectors/teaching-text.md#the-coverage-report) |
| Unembeddable course | A course whose representative version has no effective name, content, or learning outcomes in any configured official language. [Teaching text and effective text](/docs/backend/text-and-vectors/teaching-text.md#the-coverage-report) |
| Full official catalogue | The browser-cached list of courses and modules, with their filter options, that the Search filters narrow locally. [Search](/docs/backend/search-and-discovery/search.md#the-full-official-catalogue) |
| Narrowing | The browser's local filtering of the full official catalogue by name or code as text is typed into a course or module box. [Search](/docs/backend/search-and-discovery/search.md#the-full-official-catalogue) |
| Projected read | A database read that selects only the columns its caller consumes rather than loading whole rows, with the same value for those columns as the full read. [Curriculum reads](/docs/backend/catalogue/curriculum-reads.md#the-repository-and-its-shared-loaders) |
| Assumed course credits | The configured credit value, set by `ASSUMED_COURSE_CREDITS` in `config/search.toml`, that a course with no official minimum counts as in credit calculations. [Configuration](/docs/backend/configuration.md#subsystem-keys) |

## Search and comparison

| Term | Meaning |
|---|---|
| Search method | One of the four ways a query matches a course: **Exact code**, **Substring**, **Fuzzy search**, and **Semantic**. **Semantic** runs only on a site that serves the embedding features. [Search](/docs/backend/search-and-discovery/search.md#the-four-search-methods) |
| Exact code match | A query token that equals a course's official code. [Search](/docs/backend/search-and-discovery/search.md#exact-code) |
| Substring match | A query found inside a course name or official code, ignoring case. [Search](/docs/backend/search-and-discovery/search.md#substring) |
| Fuzzy match | A course whose displayed name is close to the query, such as a name with a typo or a different word order. [Search](/docs/backend/search-and-discovery/search.md#fuzzy-search) |
| Semantic match | A course whose embedded teaching text is close in meaning to the query. [Search](/docs/backend/search-and-discovery/search.md#semantic) |
| Unified search | The search that runs every search method the site serves for one query and merges their results into one entry per course. [Search](/docs/backend/search-and-discovery/search.md#one-query-four-methods) |
| Match source | A search method that returned a given result. One result can have several match sources. [Search](/docs/backend/search-and-discovery/search.md#scores-and-match-sources) |
| Search filter | One fixed control in the Search tab's filter list that narrows the held report without a search request. Only **Active only** is also a search request field. [Searching courses and modules](/docs/guides/search.md#filters) |
| Comparison meter | One of the five percentages that compare two courses: **Overall relatedness**, **Content similarity**, **Learning-outcome similarity**, and **Overlap** in each direction. [Comparison](/docs/backend/search-and-discovery/comparison.md#the-five-meters) |
| Overlap | The share of one course's teaching text that has a close match in the other course. [Comparison](/docs/backend/search-and-discovery/comparison.md#the-five-meters) |
| Verdict | The one label that summarizes a comparison: **Heavily overlapping**, **Partly overlapping**, **Same area, different content**, **Loosely related**, or **Unrelated**. [Comparison](/docs/backend/search-and-discovery/comparison.md#overlap-calibration-and-the-verdict) |
| Not available | The state of a comparison meter that has no value to show. [Comparison](/docs/backend/search-and-discovery/comparison.md#not-available) |
| Course resolver | The shared read that matches an exact canonical course identity first and an exact official code second, and returns one represented course record per input in caller order. A blank, unknown, or ambiguous input fails. [Search](/docs/backend/search-and-discovery/search.md#the-id-or-code-resolver) |
| Tier order | The configured order of the search methods that sorts merged results, with active courses before inactive ones. [Search](/docs/backend/search-and-discovery/search.md#tier-order) |

## Prerequisites and routes

| Term | Meaning |
|---|---|
| Prerequisite | A course or other requirement that a course expects before it is taken. [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md#one-structure-and-one-drawing) |
| Required prerequisite | A prerequisite that must be met, labeled **Required** in the app. [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md#categories-and-toggles) |
| Recommended prerequisite | A prerequisite that the course advises but does not demand, labeled **Recommended** in the app. [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md#categories-and-toggles) |
| Official prerequisite | A prerequisite that the university publishes. [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md#official-and-inferred-pools) |
| Inferred prerequisite | A prerequisite found by analysis of teaching text and stored separately from official prerequisites. It draws in the same graph, and a course reached only through inferred occurrences carries the **inferred** label. [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md#official-and-inferred-pools) |
| AND group | A group whose every member must be met. [Exploring prerequisites](/docs/guides/prerequisites.md#read-the-drawing) |
| OR group | A group of options of which one must be met. [Exploring prerequisites](/docs/guides/prerequisites.md#read-the-drawing) |
| Equivalence group | A group of two or more courses that analysis of teaching text treats as interchangeable. Membership in one group does not carry over to another group. [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md#equivalence-groups-and-substitutions) |
| Graph root | The course whose prerequisite graph is open in the **Prerequisites** tab. [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md#one-structure-and-one-drawing) |
| Basis | The set of courses that counts as already covered in a calculation: the completed courses or every selected course, and a custom course list in Discover. [Discovering courses](/docs/guides/discover.md#set-the-basis) |
| Exclusion | A course marked **Excluded**. It never counts as covered and no route passes through it, and the graph shows it and its own prerequisites. [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md#basis-completed-courses-exclusions-and-activity) |
| Node mark | A profile setting that completes or excludes one drawn module node in the prerequisite graph without changing the selected or completed course sets. A shared drawn node covers every source requirement it represents, and the mark applies to every calculation piece that node stands for. [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md#nodes-sharing-and-marks) |
| Active only | The setting that leaves inactive courses out of search results, the prerequisite graph and route, and the Discover lists. [Searching courses and modules](/docs/guides/search.md#course-filters) |
| Minimum route | The set of courses that meets a course's prerequisites with the fewest new credits, found with **Find minimum route**. [Minimum route](/docs/backend/prerequisites/minimum-route.md#fewest-new-credits) |
| New credits | The credits of every course in a route that is not in the basis, each course counted once. [Minimum route](/docs/backend/prerequisites/minimum-route.md#fewest-new-credits) |
| Route outcome | The result of a minimum route calculation: Exact minimum route, Approximate route, No route found, Route unresolved, No route exists, or Shortfall. [Minimum route](/docs/backend/prerequisites/minimum-route.md#route-outcomes) |
| Shortfall | The route outcome in which a module rule is below its bound because only active courses are allowed. [Minimum route](/docs/backend/prerequisites/minimum-route.md#route-outcomes) |
| Substitution | A set of courses that the university accepts in place of one course. [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md#equivalence-groups-and-substitutions) |
| Unresolved requirement | An official requirement that cannot be resolved to courses, such as a reference to a missing course. [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md#unresolved-requirements-and-ignored-parts) |
| Unexpandable content | An official module or credit requirement whose contents cannot be expanded into courses. [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md#unresolved-requirements-and-ignored-parts) |
| Free-choice content | An official requirement for freely chosen studies that draws no box and is not expanded into courses. [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md#unresolved-requirements-and-ignored-parts) |
| Option pool | The OR group that collects every official and inferred option of one category, required or recommended, for one course. [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md#official-and-inferred-pools) |
| Prerequisite expression | The stored source form of a prerequisite requirement, built from course, AND, OR, cardinality, credit and course-count nodes, with module and unresolved nodes in official requirements only. An inferred set stores it, and the compiler reads it. [Prerequisite compiler](/docs/backend/prerequisites/prerequisite-compiler.md#source-vocabulary-and-solver-structure) |
| Solver structure | The calculation representation of one prerequisite root, built from calculation pieces, which the graph, satisfaction evaluation, and minimum route read. [Prerequisites](/docs/backend/prerequisites/README.md#one-solver-structure) |
| Calculation piece | One provenance-free node of a solver structure, interned once by its kind, its values, its ordered child piece identities, and its evaluation flags. [Prerequisite compiler](/docs/backend/prerequisites/prerequisite-compiler.md#source-vocabulary-and-solver-structure) |
| Display piece | One drawn box identified within its course subtree by its displayed kind, values, and drawn children. A saved node mark names one display piece. [Prerequisite display projection](/docs/backend/prerequisites/display-projection.md#shared-drawing-identity) |
| Support binding | The link in the graph report from one calculation support to the drawn node identities and markable box identities it stands for. [Prerequisite display projection](/docs/backend/prerequisites/display-projection.md#shared-drawing-identity) |
| Drawing allowance | The counts of courses, nodes, and connections that one graph read reports against the configured drawing limit `PREREQUISITE_GRAPH_MAX_ELEMENTS`, with whether the browser may draw them. [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md#the-drawing-limit) |
| Compile limit | The configured bound `PREREQUISITE_GRAPH_MAX_COMPILED_PIECES` on the compiler calculation pieces one graph read may create. A graph that needs more pieces than the limit is refused with no solver structure, drawing, or route. [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md#the-compile-limit) |
| Allocation limit | The configured bound `PREREQUISITE_PATH_MAX_COMPACT_NODES` on the exact minimum route search. A calculation past it restarts once with the greedy search. [Minimum route](/docs/backend/prerequisites/minimum-route.md#exact-by-default) |

## Discovery and the structure of studies

| Term | Meaning |
|---|---|
| Next courses | The courses whose prerequisites the basis covers, listed in the **Discover** tab. [Discovering courses](/docs/guides/discover.md#the-three-lists) |
| Prerequisite mode | The rule for next courses: **All covered** lists a course when all of its prerequisites are covered, and **Partly covered** lists it when any one prerequisite is covered. [Next courses](/docs/backend/search-and-discovery/next-courses.md#eligibility-under-the-mode) |
| Prerequisite coverage | The share of a next course's prerequisites that the basis covers, shown separately for required and recommended prerequisites. [Next courses](/docs/backend/search-and-discovery/next-courses.md#coverage-and-the-inferred-dependence-mark) |
| Inferred dependence | The mark on a next course that is listed only because of inferred prerequisites or an inferred equivalence group. [Next courses](/docs/backend/search-and-discovery/next-courses.md#coverage-and-the-inferred-dependence-mark) |
| Recommendations | The **Recommended courses** and **Recommended modules** lists of the **Discover** tab, on a site that serves the embedding features. [Discovering courses](/docs/guides/discover.md#the-three-lists) |
| Near-duplicate | A candidate recommendation that overlaps a basis course by at least a configured share. Near-duplicates are left out of recommendations. [Recommendations](/docs/backend/search-and-discovery/recommendations.md#near-duplicate-rejection) |
| Structure of studies | The official structure of each programme in the **Structure of studies** tab, shown as modules, courses, and rules. [Planning a structure of studies](/docs/guides/structure-of-studies.md#reading-the-tree) |
| Programme | A degree programme or a bare module at the top level of the structure of studies, added with **Add programme**. [Planning a structure of studies](/docs/guides/structure-of-studies.md#adding-a-programme) |
| Holder | The programme or module that a structure operation acts on: the one an addition or replacement places, a move relocates, and a reset or delete clears. [Structure edits](/docs/frontend/structure-edits.md#placement-edits-addition-precedence-and-scoped-reset) |
| Unplaced studies | The part of the structure of studies that holds selected courses not placed under any programme or module. [Planning a structure of studies](/docs/guides/structure-of-studies.md#unplaced-studies) |
| Year tag | A small tag that shows the academic year of a module version that does not hold the current academic year. [Structure of studies in the catalogue](/docs/backend/catalogue/study-structure.md#the-root-and-the-version) |
| Course point | The unit-length mean of a course's centered, unit-length content and learning-outcomes chunk vectors, used to compute recommendation relatedness. Each chunk has equal weight. [Recommendation ranking](/docs/backend/search-and-discovery/recommendation-ranking.md#the-prepared-basis) |
| Basis vector | The one profile vector a recommendation list builds from its basis through the median-pruned mean: the hub-centered text points of the basis courses for the course list, and their stored centroids for the module list. [Recommendation ranking](/docs/backend/search-and-discovery/recommendation-ranking.md#ranking-the-trimmed-basis-vector-and-the-near-duplicate-rule) |
| Course centroid | The stored course point of one represented course, kept with its representative identity and embedding configuration. [Recommendations](/docs/backend/search-and-discovery/recommendations.md#the-stored-centroids) |

## Browser app

| Term | Meaning |
|---|---|
| Tab | One of the five views of the app: **Search**, **Compare**, **Prerequisites**, **Discover**, and **Structure of studies**. **Feedback** opens its own page and is not a tab. [course-explorer documentation](/docs/README.md#the-five-tabs) |
| Selected course | A course added to the current profile's selection. [Quickstart](/docs/guides/README.md#shared-course-state) |
| Completed course | A course marked with **Mark completed**. A completed course is always selected. [Quickstart](/docs/guides/README.md#shared-course-state) |
| Shared selection | The selected and completed course identities that every tab reads and that a structure action updates in one place. [Quickstart](/docs/guides/README.md#shared-course-state) |
| Course menu | The menu of actions on a course, the same on every course card in every tab. [Quickstart](/docs/guides/README.md#shared-course-state) |
| Module menu | The menu of actions on a module or degree programme, with its Discover actions, its structure actions, and **Show courses**. [Searching courses and modules](/docs/guides/search.md#modules-and-programmes) |
| Profile | A named set of the app's state in the browser: language, selected and completed courses, and the state of each tab. [Profiles and language](/docs/guides/profiles-and-language.md#what-a-profile-holds) |
| Open tab | The tab a browser tab shows, held in that browser tab's session storage rather than in a profile. [Profiles and language](/docs/guides/profiles-and-language.md#what-a-profile-holds) |
| App language | The language of the app's interface and course names in a profile, either Finnish or English. [Profiles and language](/docs/guides/profiles-and-language.md#the-language-control) |
| Bottom bar | The bar at the bottom of the app at a phone width, with one button for each served tab and **More**. [Using the app on a phone](/docs/guides/phone.md#the-bottom-bar) |
| Bottom notice | A temporary message at the bottom of the app that reports an action's result and can offer a button or link one phrase inside its words to a related surface. [Browser app](/docs/frontend/browser-app.md#profiles-and-shared-course-state) |
| Docs | The documentation wiki inside the app, opened from **Docs**. [Documentation wiki](/docs/frontend/documentation-wiki.md#the-wiki-in-the-app) |
| Feedback page | The standalone page at `/feedback` that renders the configured feedback definition, its answers, its chosen images, and one publication choice, and returns to the app without becoming a tab. [Feedback page](/docs/frontend/feedback-page.md#the-page-and-the-app) |
| Plan code | The open profile drawn as a loop of small QR codes, each carrying its piece number and the series total, which a scanner page of another device reads in any order. [Profiles and language](/docs/guides/profiles-and-language.md#moving-a-profile-with-a-flashing-code) |
| Scanner page | The standalone page at `/scan` that reads a plan code through the camera, shows the pieces it holds, and confirms the profile they rebuild, without sending a camera frame to the site. [Browser app](/docs/frontend/browser-app.md#the-scanner-page) |
| Study-plan format | One file type listed for study-plan import: a saved plan page, a plan PDF, or a script capture. [Importing a study plan](/docs/guides/importing-a-study-plan.md#the-study-plan-formats-a-site-offers) |
| Study-plan import script | One complete console script the app copies for a platform's plan page, which reads the open page and downloads one capture file without a network request. [Profiles and language](/docs/guides/profiles-and-language.md#copying-an-import-script) |
| Waiting module | A module in an imported plan whose parent scope needs a version choice before placement can match it. [Importing a study plan](/docs/guides/importing-a-study-plan.md#waiting-modules) |
| Version choice | The selection of one exact module version from the versions a module group offers, through the **Choose module version** dialog or the version list above the structure. [Planning a structure of studies](/docs/guides/structure-of-studies.md#choosing-an-exact-module-version) |
| Sisu capture | The file the Sisu import script downloads from a plan in Sisu's structure of studies view, which the app imports as one profile. [Importing a Sisu plan](/docs/guides/sisu-import.md#the-script) |
| Peppi capture | The file the Peppi import script downloads from a HOPS page in Peppi's Tarkastelu view, which the app imports as one profile. [Importing a Peppi plan](/docs/guides/peppi-import.md#the-script) |
| Browser state | The saved state of every profile, kept in the browser's local storage. [System boundaries](/docs/architecture/boundaries.md#user-state-in-the-browser) |
| Read cache | The bounded in-memory store of successful reads and calculations above the tab panes, scoped to the serving dataset identity and never part of a profile or browser storage. Successful study structures also persist in a derived store under that identity, their root, and their module-version selection. [Browser app](/docs/frontend/browser-app.md#saved-state-and-transient-reports) |
| Discovery cache | The bounded persistent store of successful next-course, course recommendation, and module recommendation reports above the tab panes, scoped to the serving dataset identity. [Browser app](/docs/frontend/browser-app.md#saved-state-and-transient-reports) |

## Inference

| Term | Meaning |
|---|---|
| Inference | The stage that reads teaching text with a language model and proposes inferred prerequisites and equivalence groups. [Inference](/docs/backend/inference/inference.md#what-inference-produces) |
| Target course | The course whose prerequisites one inference run proposes. [Inference](/docs/backend/inference/inference.md#the-target-course-and-its-teaching-text) |
| Finding | One proposed required option, recommended option, or equivalence group, with all of its member courses considered together. [Inference experiments](/docs/experiments/inference/README.md#the-question) |
| Packet | The target course and its ordered candidate courses, with their identities, effective teaching text, and selected prompt cells, assembled as the input to one inference request. [Inference](/docs/backend/inference/inference.md#the-target-course-and-its-teaching-text) |
| Prompt fields | The official text fields one inference prompt carries, selected separately for the target course and the candidate pool from name, content, outcomes, prerequisite text, and additional information. [Inference](/docs/backend/inference/inference.md#candidate-retrieval-and-rerank) |
| Local key | One configured local model runtime variant, with its context size, measured context ceiling, KV cache, batch settings, and speculation settings. The fit rule tests these keys in configuration order. [Inference](/docs/backend/inference/inference.md#the-generation-model-and-artifact-keys) |
| Label safety | The rule that keeps official prerequisite structure out of candidate selection and model inputs. [Inference](/docs/backend/inference/inference.md#label-safety) |
| Rerank | The step that scores a pool of candidate courses against the target course and keeps the strongest candidates for the language model. [Inference](/docs/backend/inference/inference.md#candidate-retrieval-and-rerank) |
| Cross-encoder | The reranking model that scores a target and a candidate together and returns one score for that pair. [Inference](/docs/backend/inference/inference.md#candidate-retrieval-and-rerank) |
| Proposal | One validated inference result for one target course. [Inference](/docs/backend/inference/inference.md#proposals-and-publication) |
| Finding flag | A mark of uncertainty that the language model attaches to one proposed option or equivalence group. [Inference](/docs/backend/inference/inference.md#what-inference-produces) |
| Publication | The inference step that writes the accepted proposals into the stored inferred prerequisites and equivalence groups, replacing the stored result as a whole. [Inference](/docs/backend/inference/inference.md#proposals-and-publication) |
| Inferred set | The stored inferred prerequisites of one course, with their coverage state. [Data model](/docs/backend/catalogue/data-model.md#inferred-prerequisites-and-equivalence-groups) |
| Inference coverage | The counts of eligible, retained complete, published, and uncovered target courses that the inference coverage report gives. [Inference](/docs/operations/admin-console/inference.md#inference-coverage) |
| Disposition | An operator decision recorded for one target course: done, failed, or automatic. [Inference scheduling and disposition](/docs/backend/inference/inference-scheduling.md#operator-disposition) |

## Configuration

| Term | Meaning |
|---|---|
| Subsystem file | One TOML file under `config/` that holds the non-secret settings of one subsystem, including its machine and site identity, copied from a tracked template under `examples/config/`. [Configuration](/docs/backend/configuration.md#where-values-live) |
| Environment file | The `.env` file at the repository root, ignored by Git, that holds the credentials that must change per machine. [Configuration](/docs/backend/configuration.md#where-values-live) |
| Settings family | The group of settings that one settings class loads and validates. [Settings loading](/docs/backend/settings-loading.md#settings-classes) |
| Settings owner | The configuration module that reads the subsystem files and the environment file for every settings family. [System context](/docs/architecture/system-context.md#how-the-parts-are-configured) |
| University table | `universities.toml` at the repository root, the one tracked file that holds every per-university value, with one entry per university key. [Configuration](/docs/backend/configuration.md#where-values-live) |
| University map | The validated mapping of university keys to entries that the settings load from the university table once per process. [Configuration](/docs/backend/configuration.md#where-values-live) |
| Instance key | The one configured university an instance presents, `INSTANCE_KEY` in `config/web.toml`, which selects an entry of the university map, supplies the curriculum source, and names the Compose project and containers. [Configuration](/docs/backend/configuration.md#where-values-live) |
| Source family | The curriculum source family one university map entry names: `sisu`, `peppi_legacy`, `peppi_psg`, or `guide`. [Source families](/docs/backend/catalogue/source-families.md#source-families) |
| Display label | The lowercase brand label both apps render as `course-explorer/<display label>`. The configured university's map entry supplies the default, and `INSTANCE_DISPLAY_LABEL` in `config/web.toml` overrides it. [Configuration](/docs/backend/configuration.md#where-values-live) |
| Compose environment file | The temporary environment file that the administration command generates for each Docker Compose run and deletes afterwards. [Configuration](/docs/backend/configuration.md#the-compose-environment-file) |
| Feature read | The one `POST /api/features` read the browser app makes before its shell mounts, reporting the site's feature switches and serving dataset identity and running no command. [Web API](/docs/backend/interfaces/web-api.md#the-routes) |
| Serving dataset identity | The opaque digest of the serving generation and the selected dataset identity, or of the serving generation and null when a bootstrap site reads its configured database. Every cached web response reports it, and browser caches are scoped to it. [Web API](/docs/backend/interfaces/web-api.md#the-serving-dataset-identity) |
| Serving generation | The random value that the web server's supervisor creates once at startup and that every front router and worker process it starts inherits. A restart of the web server creates a new one. [Web supervisor](/docs/backend/interfaces/web-supervisor.md#startup-and-validation) |
| Feature switch | One of the three settings in `config/web.toml` that decide which features a site serves: `WEB_EMBEDDINGS_ENABLED` for comparison, recommendations, and semantic search, `WEB_INFERENCE_ENABLED` for inferred prerequisites, and `WEB_PREREQUISITES_ENABLED` for the prerequisite graph, Next courses, and the Prerequisites covered read. [System boundaries](/docs/architecture/boundaries.md#feature-switches) |

## Capture and data preparation

| Term | Meaning |
|---|---|
| Capture | One run that downloads course and module data from the public curriculum source and stores every response byte for byte. [Ingestion](/docs/backend/catalogue/ingestion.md#what-ingestion-does) |
| Manifest | The record of one capture: every response, object, curriculum period, and content hash it holds. [Ingestion](/docs/backend/catalogue/ingestion.md#captures-are-immutable-and-verified) |
| Stored response | One file that holds the exact bytes of one response from the public curriculum source, named by the hashes of its request and its body and never overwritten. [Ingestion](/docs/backend/catalogue/ingestion.md#captures-are-immutable-and-verified) |
| Source snapshot | The stored position and hash of one captured source object. [Ingestion](/docs/backend/catalogue/ingestion.md#captures-are-immutable-and-verified) |
| Normalization | The step that validates the current capture and converts it into official courses, modules, versions, and rules. [Ingestion](/docs/backend/catalogue/ingestion.md#what-ingestion-does) |
| Embedding | A vector that represents the meaning of a piece of teaching text. [Embeddings](/docs/backend/text-and-vectors/embeddings.md#what-is-embedded) |
| Chunk | One overlapping piece of the teaching text of a representative version, embedded and stored with its vector. [Embeddings](/docs/backend/text-and-vectors/embeddings.md#chunking) |
| Embedding hub | The mean of the catalogue's unit vectors. Search, comparison, and recommendations subtract it before measuring similarity, so unrelated courses score close to zero. Comparison and recommendations subtract a separate outcomes hub from learning-outcomes text. [Embeddings](/docs/backend/text-and-vectors/embeddings.md#the-hubs) |
| Outcomes hub | The embedding hub computed over learning outcomes text only, used when comparing learning outcomes. [Embeddings](/docs/backend/text-and-vectors/embeddings.md#the-hubs) |

## Serving data

| Term | Meaning |
|---|---|
| Serving artifact | A derived file or database table prepared for serving one dataset. [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md#what-a-build-writes) |
| Serving database | The database whose data a site serves: the configured database on a bootstrap site, or the Selected dataset once one is enrolled. [Datasets](/docs/operations/datasets.md#the-two-pointers-and-their-receipts) |
| Lookup projection | The canonical identity, code, and name projection of the serving dataset that the supervisor builds once and every worker process inherits when it answers a represented-course read. [Web supervisor](/docs/backend/interfaces/web-supervisor.md#startup-and-validation) |
| Catalogue artifact | The current build's prebuilt full official catalogue, filter-options, and plan-key artifacts, which the three catalogue routes serve without running a command. The serving process preloads their plain and gzip bodies once. [Serving state](/docs/backend/interfaces/serving-state.md#the-catalogue-artifact) |
| Hub pair | The embedding hub and outcomes hub of one embedding configuration, stored in that configuration's directory of the artifact family. [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md#the-artifact-family-the-build-directory-and-the-embedding-directory) |
| Model artifact | The pinned model file that the embedding, generation, rerank, or translation service serves. [Model presets](/docs/getting-started/model-presets.md#what-a-preset-holds) |
| Model preset | One tracked set of model and artifact values that the worker install applies once to the working `config/inference.toml` and `config/translation.toml`. [Model presets](/docs/getting-started/model-presets.md#what-a-preset-holds) |
| Serving artifact build | A prepared version of a dataset's serving artifacts. Its catalogue, filter-options, and plan-key artifacts and study fragments occupy one build directory, its embedding files occupy the family's embedding directory, and the family's `current` symlink names the active build. [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md#what-a-build-writes) |
| Artifact family | The serving artifact outputs of one serving database and academic year. A family holds a current build and one embedding directory per built embedding configuration. [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md#the-artifact-family-the-build-directory-and-the-embedding-directory) |
| Artifact family key | The digest of the serving database name and the academic year that names one artifact family. [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md#the-artifact-family-the-build-directory-and-the-embedding-directory) |
| Current build | The artifact build directory named by an artifact family's `current` symlink, which holds the catalogue, filter-options, and plan-key artifacts and the study fragments. [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md#the-artifact-family-the-build-directory-and-the-embedding-directory) |
| Opened set | The one set of serving artifacts a process opens from an artifact family: the current build's artifacts and study fragments and, on a site that serves the embedding features, the configured embedding directory's hub pair and shared stores. [Serving state](/docs/backend/interfaces/serving-state.md#the-artifact-set-and-the-catalogue-artifact) |
| Embedding directory | The `embedding-<configuration hash>` directory of an artifact family that holds one embedding configuration's hub pair and shared centroid, module version vector, and chunk stores. [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md#the-artifact-family-the-build-directory-and-the-embedding-directory) |
| Shared serving store | The read-only mapped course centroid matrix, module version vector matrix, and descriptive chunk file that worker processes share on a site that serves the embedding features. [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md#what-a-build-writes) |
| Module version vector | A unit-length vector that represents one module version's teaching content, formed from the centroids of its member courses. [Embeddings](/docs/backend/text-and-vectors/embeddings.md#module-vectors) |
| Study fragment | One projected module version with its member list and year tag, or an unavailable marker, beside a group entry per module group for the policy's one selected version at the build year. [Structure projection](/docs/backend/catalogue/structure-projection.md#study-fragments) |
| Packed search relation | The dataset's group, packed vector block, and metadata tables used by exact semantic search. [Search](/docs/backend/search-and-discovery/search.md#the-packed-exact-read) |
| Native code | C++ compiled into machine instructions, loaded as a shared library by Python or as an extension by PostgreSQL. [Native libraries](/docs/architecture/native-libraries.md#the-three-serving-libraries) |
| Native fact handle | A worker-owned native database connection and retained prerequisite facts reused across compilations. [Prerequisite compiler](/docs/backend/prerequisites/prerequisite-compiler.md#compiler-and-fact-loader) |

## Administration

| Term | Meaning |
|---|---|
| Administration command | The command `scripts/admin.py`, which runs the operator menu and the machine commands for the stages, datasets, reports, and maintenance. [Administration commands](/docs/backend/interfaces/administration-commands.md#the-administration-command) |
| Operator menu | The numbered interactive menu of the administration command, used to set up, run, and report on the stages. [Operator menu](/docs/operations/operator-menu.md#the-main-menu) |
| Stage | One of the four kinds of preparation work: ingestion, embedding, translation, and inference. [Operations](/docs/operations/README.md#the-four-stages) |
| Local stage | A stage that runs on the machine that runs the administration command: ingestion and embedding. [System context](/docs/architecture/system-context.md#where-each-stage-runs) |
| Remote stage | A stage that runs on the worker: translation and inference. [System context](/docs/architecture/system-context.md#where-each-stage-runs) |
| Lifecycle | The state of a stage: idle, starting, running, paused, stopped, completed, or failed. A status read reports a starting or running stage with no live process as interrupted. [Stage lifecycle](/docs/operations/stage-lifecycle.md#the-durable-states) |
| Worker | The host that runs the remote stages on its own copy of the Working dataset, either a separate machine reached over SSH or the instance's worker container. [System context](/docs/architecture/system-context.md#the-parts) |
| Worker host kind | The kind of host the worker runs on, `WORKER_HOST_KIND` in `config/worker.toml`: `linux` for a native Linux host reached over SSH, `wsl` for a Windows host that runs the stage inside a WSL distribution, or `same-machine` for the instance's own worker container. [Configuration](/docs/backend/configuration.md#deciding-between-a-subsystem-file-and-the-environment-file) |
| Same-machine worker | The worker container of the instance's own stack, selected by the `same-machine` worker host kind. [Server containers](/docs/operations/server-containers.md#the-same-machine-worker-service) |
| Worker install | The interactive install that `scripts/install-worker.sh` runs on the worker host to prepare its packages, working files, identity, model preset, and runtimes. [Installing a worker](/docs/getting-started/worker-install.md#the-install-steps) |
| Worker code update | The operation `setup worker` and the console's **Worker code update** action, which fast-forwards the worker checkout to one origin branch and installs its locked project environment. A same-machine worker refuses it. [Worker sessions](/docs/operations/worker-sessions.md#explicit-setup-and-the-recurring-start) |
| Request path | The route from the browser app through the web server to the database and the embedding service. [System context](/docs/architecture/system-context.md#the-request-path) |
| Front router | The web server process that listens on the configured loopback port, admits each request, forwards it to one worker process, and writes its request record. [Front router](/docs/backend/interfaces/front-router.md#the-process-tree) |
| Supervisor | The web server process that resolves settings, opens the serving artifacts, builds the lookup projection and shared cache regions, forks the worker processes, and starts the front router. Every child inherits its serving generation, and it replaces an exited child on the same socket. [Web supervisor](/docs/backend/interfaces/web-supervisor.md#startup-and-validation) |
| Worker process | One of the `WEB_WORKERS` web server processes that serve dataset reads behind the front router. [Web supervisor](/docs/backend/interfaces/web-supervisor.md#startup-and-validation) |
| Admission control | The front router's limits on API requests when `ADMISSION_ENABLED` is true, scaled by the load regime. [Admission control](/docs/backend/interfaces/admission-control.md#what-admission-control-limits) |
| Admission class | The class the front router gives one API request: free, light, or heavy. [Admission control](/docs/backend/interfaces/admission-control.md#the-three-admission-classes) |
| Load meter | A rule that maps measured CPU or request activity to a load score or a load regime. [Admission control](/docs/backend/interfaces/admission-control.md#the-load-score) |
| Load score | The configured weighted sum of whole-host CPU utilization and the front router's light and heavy request activity over the configured load window. [Admission control](/docs/backend/interfaces/admission-control.md#the-load-score) |
| Load regime | The admission state derived from the load score: headroom, middle, or saturated. Saturation holds until the score falls below the configured release line. [Admission control](/docs/backend/interfaces/admission-control.md#the-load-regimes) |
| Heavy budget | The core-seconds of heavy requests one user may spend in one window. It moves linearly from `ADMISSION_HEAVY_BUDGET_CORE_SECONDS` at the headroom position to `ADMISSION_HEAVY_BUDGET_SATURATED_CORE_SECONDS` at saturation. [Admission control](/docs/backend/interfaces/admission-control.md#the-heavy-budget) |
| Graph cost cache | The front router's process-memory store of the measured elapsed cost of each prerequisite graph build, keyed by the serving dataset identity and the graph cache field of the request. [Admission control](/docs/backend/interfaces/admission-control.md#what-admission-control-limits) |
| Preparation path | The route from the administration command through the four stages to the database. [System context](/docs/architecture/system-context.md#the-preparation-path) |
| Worker session | One run of a remote stage on the worker, from its prepared database copy to the return of the result. [Worker sessions](/docs/operations/worker-sessions.md#what-a-session-binds) |
| Checkout identity | The branch and the HEAD revision of one Git checkout, which setup and preflight read on the server and on the worker. [Administration commands](/docs/backend/interfaces/administration-commands.md#the-server-status-report) |
| Dataset | One complete database of courses, modules, and derived data. [Datasets](/docs/operations/datasets.md#dataset-snapshot-and-backup) |
| Dataset role | One of the two positions a dataset holds, Selected or Working, each named by one pointer file under the administration state root. [Datasets](/docs/operations/datasets.md#the-two-pointers-and-their-receipts) |
| Dataset receipt | The record kept for one dataset that names its dataset id, database name, enrollment kind, retained dump digest, and the verification read from the database. [Datasets](/docs/operations/datasets.md#the-two-pointers-and-their-receipts) |
| Enrollment | The step that records a dataset with a receipt under the administration state root and publishes the role pointer that names it. The application and its loaders never enroll a dataset at startup. [Datasets](/docs/operations/datasets.md#enrolling-a-dataset) |
| Dataset promotion | The operation that copies one enrolled dataset to Selected, builds its serving artifacts, re-creates the site container, and proves the copy is served, restoring the previous selection on failure. [Datasets](/docs/operations/datasets.md#promotion-to-selected) |
| Selected dataset | The enrolled dataset that the Selected pointer names and the web server serves. [Datasets](/docs/operations/datasets.md#the-two-pointers-and-their-receipts) |
| Working dataset | The enrolled dataset that the Working pointer names and the pipeline stages write. It is optional and never changes Selected. [Datasets](/docs/operations/datasets.md#the-two-pointers-and-their-receipts) |
| Bootstrap | A state root with neither pointer and no dataset or session records, which serves the configured database directly. [Datasets](/docs/operations/datasets.md#the-two-pointers-and-their-receipts) |
| Host bootstrap | `scripts/self-host.sh`, the host command that prepares the shared directory, builds or reuses the setup image, and runs the setup workflows, stack verbs, proxy publication, and deployment inside the administration image. It is a different concept from a bootstrap state root. [First-run installation reference](/docs/operations/first-run-setup.md#the-bootstrap) |
| Database snapshot | A verified dump of one dataset, taken when a worker session starts and when it returns. [Datasets](/docs/operations/datasets.md#snapshots-and-verification) |
| Dataset return | The step that brings the worker's finished database back and publishes it as Working. [Datasets](/docs/operations/datasets.md#the-return-and-the-working-role) |
| Dataset rotation | The step after a dataset return that keeps each role's current dataset and its predecessor, and deletes older Working ancestors outside both pairs. [Datasets](/docs/operations/datasets.md#rotation) |
| Catalogue summary | A read-only report of the counts of curriculum periods, courses, active courses, course versions, modules, and module versions in a dataset. [Ingestion](/docs/backend/catalogue/ingestion.md#the-catalogue-summary) |
| Coverage report | A read-only report on how much of the named dataset role has translations, embeddings, and inferred prerequisites. [Operator menu](/docs/operations/operator-menu.md#coverage-and-summaries) |
| Periodic reboot | A restart of the worker after a configured amount of model run time. [Stage lifecycle](/docs/operations/stage-lifecycle.md#the-periodic-reboot) |
| Administration surface | The administration console and the administration backend, with their own package, configuration, and process beside the web server. [System context](/docs/architecture/system-context.md#the-administration-surface) |
| Administration console | The separate signed-in browser application with the tabs **Dashboard**, **Data preparation**, **Inference**, **Logs**, **Settings**, and **Feedback**, which runs fixed administration commands. The **Datasets** panel of the Settings tab shows the Selected and Working datasets. [Administration console](/docs/operations/admin-console/README.md#the-tabs) |
| Administration backend | The separate loopback process that signs an operator in, admits each console request, and runs the fixed command behind it. [Console access and records](/docs/operations/admin-console/access-and-records.md#the-separate-backend) |
| Instance stack | The Compose project of one instance, named from its instance key: the `db`, `embedding`, `web`, and `admin` services, the `sender` service on a site that publishes feedback, and the `worker` service on a same-machine host. [System context](/docs/architecture/system-context.md#the-parts) |
| Site container | The Compose `web` service that runs the site backend from the site image. [Server containers](/docs/operations/server-containers.md#the-image-targets) |
| Site image | The image built from the `site` target of `docker/server/Dockerfile`, which the site container runs. [Server containers](/docs/operations/server-containers.md#the-image-targets) |
| Administration container | The Compose `admin` service that runs the administration backend from the administration image, with the host's Docker socket and checkout mounted. [Server containers](/docs/operations/server-containers.md#mounts) |
| Administration image | The image built from the `admin` target of `docker/server/Dockerfile`, which the administration container and the feedback sender run. [Server containers](/docs/operations/server-containers.md#the-image-targets) |
| Machine-wide site proxy | The Compose project `course-explorer-proxy` in `proxy/` under `ADMIN_SHARED_ROOT` that serves every published site on the host from one Caddy container with one imported site file per publishing checkout. [Machine-wide site proxy](/docs/operations/site-proxy.md#the-project) |
| Local mode | One of the two serve modes, in which the site and the administration console answer on their loopback ports and no proxy starts. The setup writes `http://localhost:<web_port>/` as `WEB_APP_URL` when no address is given. [Self-hosting](/docs/getting-started/self-hosting.md#the-two-serve-modes) |
| Domain mode | One of the two serve modes, in which the site is published through the machine-wide site proxy at its HTTPS address outside loopback without an explicit port and the administration console answers on loopback. [Self-hosting](/docs/getting-started/self-hosting.md#the-two-serve-modes) |
| Site file | The checkout-scoped Caddy file `sites/<instance_key>-<checkout_hash>.caddy` that the machine-wide site proxy imports for one publishing checkout. [Machine-wide site proxy](/docs/operations/site-proxy.md#the-site-file) |
| Administration session | One signed-in grant of the administration backend, held in that process's memory until it reaches its configured idle or total lifetime, the operator signs out, the stored credential changes, or the backend restarts. [Console access and records](/docs/operations/admin-console/access-and-records.md#sessions) |
| Anonymous session | An in-memory grant of the administration backend that carries the CSRF token used to sign in and grants no administration access. [Console access and records](/docs/operations/admin-console/access-and-records.md#the-session-requirement) |
| Anonymous session creation limit | The server-wide count of fresh anonymous sessions the administration backend admits in a sliding window. Reusing a live session consumes none of the count. [Console access and records](/docs/operations/admin-console/access-and-records.md#the-anonymous-session-creation-limit) |
| Administration lock | The file `data/admin-web/lock` that three consecutive failed sign-ins create. While it exists, the administration backend refuses every request. [Console access and records](/docs/operations/admin-console/access-and-records.md#the-lock) |
| Command log | The administration backend's bounded record of its explicit commands, its failed automatic reads, and its sign-in, failed sign-in, and lock events. [Console access and records](/docs/operations/admin-console/access-and-records.md#the-command-log) |
| Request record | One line the web server appends for one HTTP request: its hour, route, status, and duration. [Console access and records](/docs/operations/admin-console/access-and-records.md#request-records-and-the-usage-report) |
| Next-course report cache | The byte-bounded shared region that holds next-course reports for reuse across worker processes. The supervisor creates it before the fork, and the next-course and prerequisite coverage commands read it. [Next-course coverage and eligibility](/docs/backend/search-and-discovery/next-course-coverage.md#report-reuse) |
| Usage report | The report of the request records in one window of hours, with the request count, the mean duration, the p95 and p99 durations, and one row per route. Each report prunes the records older than the configured retention. [Console access and records](/docs/operations/admin-console/access-and-records.md#request-records-and-the-usage-report) |
| Feedback definition | The ordered feedback fields with their English and Finnish labels and options, the image upload limits, and the GitHub issue mapping, held in `config/feedback-form.json`. [Configuration](/docs/backend/configuration.md#the-feedback-application-store) |
| Feedback application store | The separate PostgreSQL database that `config/feedback.toml` names, which holds the feedback submissions and their publication state apart from every curriculum dataset. [Configuration](/docs/backend/configuration.md#the-feedback-application-store) |
| Feedback publication | The sender's one bounded attempt to turn one opted-in feedback submission into one GitHub issue in the configured repository, recorded on the submission as its publication state. [Feedback publication states](/docs/backend/feedback-publication-states.md#the-two-starting-states) |
| Backup file | One file under `data/backups` that the backup cleanup lists and can delete. [Datasets](/docs/operations/datasets.md#manual-cleanup) |
| App rebuild | The maintenance command that builds the site image, re-creates the database and embedding containers, re-creates the site container, and proves its loopback bind. [Setup and preflight](/docs/operations/setup-and-preflight.md#the-two-rebuild-scopes) |
| Administration rebuild | The maintenance action that builds the administration image and restarts the administration backend, which signs every operator out. [Setup and preflight](/docs/operations/setup-and-preflight.md#the-two-rebuild-scopes) |

## Development logs

| Term | Meaning |
|---|---|
| Development log | A page in the development logs that records an experiment's question, method, results, and open questions. [Development logs](/docs/experiments/README.md#what-a-log-states) |
