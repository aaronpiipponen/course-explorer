# Command line

The feature read scripts delegate to package commands and print one JSON report each, and the administration command and the example data loader sit beside them.

## The scripts

The feature read scripts answer one read each and print one JSON report line. Each one parses its arguments and calls one command function, so a rule lives in a package command and never in the script.

The search, comparison and recommendation scripts open the artifact set, which follows the site's embedding switch. `scripts/search.py` runs the semantic method when the opened set holds embedding reads and the three lexical methods alone when it holds none. `scripts/module_search.py` does the same for modules. `scripts/compare_courses.py`, `scripts/recommendations.py` and `scripts/recommended_modules.py` read the opened set's embedding data and fail when it holds none, because those features need the embedding artifacts. [Search](/docs/backend/search-and-discovery/search.md#a-site-without-semantic-matching) and [Recommendation ranking](/docs/backend/search-and-discovery/recommendation-ranking.md#recommendation-composition) state each behavior.

Every script below refuses a rejected input through the command's exception and a missing or unknown argument with the `argparse` usage message, as [How a command behaves](#how-a-command-behaves) states.

[Search](/docs/backend/search-and-discovery/search.md), [Comparison](/docs/backend/search-and-discovery/comparison.md), [Next courses](/docs/backend/search-and-discovery/next-courses.md), [Recommendations](/docs/backend/search-and-discovery/recommendations.md), [Recommendation ranking](/docs/backend/search-and-discovery/recommendation-ranking.md), and [Structure of studies in the catalogue](/docs/backend/catalogue/study-structure.md) describe the reads and their reports.

### `scripts/module_search.py`

- **Takes** a positional `query` and the options in [Command adapters](/docs/backend/interfaces/command-adapters.md#argument-contracts): `--display-language` required, `--semantic-min-score`, `--fuzzy-min-score` and `--active-only`.
- **Returns** one module search over one query, with every search method the opened artifact build serves merged into one entry per matching module version.
- **Refuses** the shared input and argument failures.

### `scripts/search.py`

- **Takes** a positional `query` and `--display-language` required, `--semantic-min-score`, `--fuzzy-min-score` and `--active-only`.
- **Returns** one unified search over one query, with every search method the opened artifact build serves merged into one entry per course. The search report repeats the effective semantic and fuzzy thresholds, the activity scope, and the tier order it used.
- **Refuses** the shared input and argument failures.

### `scripts/catalogue.py`

- **Takes** no argument, no option and no input.
- **Returns** the full official catalogue the browser narrowing boxes filter locally. The catalogue report carries every represented course's canonical identity, code, FI and EN names, credits and activity flag, and every canonical module's policy versions first and then its other stored versions, each with its exact version identity, kind, code, FI and EN names, validity bounds, period memberships and `selected_by_policy`. It also carries the `filter_options` object with the build year, the academic years, the whole-catalogue credit bounds, the credit-slider step and the module types.
- **Refuses** the shared input and argument failures.

### `scripts/compare_courses.py`

- **Takes** `course_a` and `course_b` as positional arguments, with no option.
- **Returns** the five meters and the verdict for two course identities. The comparison report carries both summaries, the meters, and the verdict.
- **Refuses** the shared input failures, and it fails when the opened set holds no embedding reads.

### `scripts/prerequisites.py`

- **Takes** a positional `course_code` and the options in [Command adapters](/docs/backend/interfaces/command-adapters.md#argument-contracts): `--completed`, `--selected`, `--excluded`, `--completed-node` and `--excluded-node` append, `--include-recommended`, `--include-inferred`, `--active-only`, `--basis` with `completed` or `selected`, and `--route` store true.
- **Returns** the prerequisite graph of one course, or its minimum-new-credit route with `--route`. The graph report carries the solver structure, the drawing when the configured allowance permits it, and the drawing counts. It carries no computed box states, because the browser evaluates those from the structure it holds. The route report carries the outcome, the new credits, the new courses, and the located problems.
- **Refuses** the shared input failures, an invalid node key, an excluded opened root and a missing solver bundle, as [Scope, basis, and toggles](#scope-basis-and-toggles) and [The graph and the route](#the-graph-and-the-route) state.

### `scripts/next_courses.py`

- **Takes** `--selected`, `--completed` and `--custom` append, `--basis` with the choices `completed`, `selected` and `custom`, `--mode` with the choices `all` and `at_least_one`, `--display-language` required, `--include-inferred`, and the mutually exclusive `--active-only` and `--all-courses`.
- **Returns** the courses the chosen basis covers under the chosen mode. The next-course report carries the three canonical input sets, the chosen basis, the mode, the language and activity flags, and the ordered results. `--custom` supplies the custom basis list.
- **Refuses** the shared input and argument failures.

### `scripts/recommendations.py`

- **Takes** `--selected`, `--completed` and `--custom` append, `--basis` with the choices `completed`, `selected` and `custom`, `--display-language` required, and the mutually exclusive `--active-only` and `--all-courses`.
- **Returns** the courses similar to the chosen basis, ranked. `--custom` supplies the custom basis list. The recommendation report carries the similar courses alone, with the basis as its only exclusion.
- **Refuses** the shared input failures, and it fails when the opened set holds no embedding reads.

### `scripts/recommended_modules.py`

- **Takes** the same set as `recommendations.py`, with `--min-similarity` float.
- **Returns** the modules and degree programmes whose stored vectors are closest to the chosen basis, one row per module group with its build-year summary and its Similarity meter reading. `--custom` supplies the custom basis list, `--min-similarity` overrides the configured floor, and `--active-only` leaves out a module whose members are all inactive.
  - The report carries one row per module group with its build-year summary, its `relatedness` meter reading in 0 to 100, and the effective minimum beside the display language.
  - The configured minimum is its only cut, so the report has no result cap.
- **Refuses** the shared input failures, and it fails when the opened set holds no embedding reads.

### `scripts/study_structure.py`

- **Takes** a positional `root_group_id` and `--module-version GROUP_ID=VERSION_ID` append. The root is one canonical module identity from the catalogue report, and each exact version identity is for an ambiguous canonical group.
- **Returns** the official structure of one degree programme or module. The structure report carries the root, its rules, its nodes, and each module's `year_tag` for a version that does not hold the current academic year. The web batch report carries every requested root, the roots it could not project, and the roots whose canonical group needs an explicit version selection.
- **Refuses** the shared input and argument failures.

Eight further entry points run beside the read scripts: `scripts/admin.py`, `scripts/mock_data.py`, `scripts/build_native.py`, `scripts/self-host.sh`, `scripts/install-worker.sh`, and the three module commands `python -m course_explorer_web.launch` for the site image, `python -m course_explorer_admin_web` for the administration image, and `python -m course_explorer.feedback.sender` for the `sender` service.

`scripts/self-host.sh` runs the example and real-database setup workflows, the stack start and stop, the proxy publish and unpublish, and the container deployment of its own checkout inside the administration image. `scripts/install-worker.sh` checks for Git, curl and a Git checkout, installs `uv` when it is absent, syncs the locked environment and runs the worker install from the checkout the script sits in.

The administration command and the example data loader are described in [Administration commands](/docs/backend/interfaces/administration-commands.md), the scripts and the module commands in [Command adapters](/docs/backend/interfaces/command-adapters.md), the sender in [Feedback publication](/docs/backend/feedback-publication.md), and the two host scripts in [Self-host and deploy commands](/docs/backend/interfaces/self-host-and-deploy-commands.md) and [Installing a worker](/docs/getting-started/worker-install.md).

## How a command behaves

A feature read script runs in the process that calls it, prints exactly one JSON report line on standard output, and returns exit status 0. A rejected input raises from the command and the script does not catch it, so a failed call prints no report and the caller sees the failure.

| Situation | What happens | Report |
|---|---|---|
| Successful call | Exit status 0 | One JSON report line on standard output |
| Rejected input | The command raises and the script does not catch it, so the caller sees the failure | None printed |
| Missing or unknown argument | `argparse` exits with a usage message before any command call | None printed |

A read command that queries course rows uses a database context on the [selected dataset](/docs/reference/glossary.md#administration). Module search, course recommendations and recommended modules read the lookup projection and opened artifact stores without a database connection of their own. [Command adapters](/docs/backend/interfaces/command-adapters.md#the-cli-serving-context) describes the script context that opens the engine and builds the projection those commands receive. The report of a command is self-contained and holds the result of its read.

## Identities and language

The commands that take a course identity accept either a canonical identity or an exact official code, and a canonical identity takes precedence. A blank input, an unknown input, and an official code held by more than one course each fail instead of resolving to a guess.

The structure command takes one canonical module identity from the catalogue report and an exact version identity for each ambiguous canonical group, the search command accepts a text query, and the catalogue command takes no input.

Five commands render official names and therefore take the app language: search, module search, next courses, recommendations, and recommended modules. The other commands select no app language. [Command adapters](/docs/backend/interfaces/command-adapters.md#argument-contracts) states each option name, its value and its default.

## Scope, basis, and toggles

The activity scope starts differently by command.

| Command | Activity default |
|---|---|
| Next course, recommendation and recommended modules | Inactive courses left out |
| Search, module search and prerequisites | Inactive courses included |
| Catalogue | Carries every course's activity flag, so the browser applies the activity scope to its local filter |
| Comparison and structure | Take no activity option |

The basis option chooses which set counts as covered and defaults to the completed set.

- The next-course, recommendation and recommended-modules commands accept `completed`, `selected` and `custom`.
- The prerequisite and prerequisite coverage commands keep `completed` and `selected`.

On the prerequisites and discovery commands, the completed and selected inputs are repeatable and accept canonical identities or exact official codes, and the three discovery commands accept a repeatable `--custom` input the same way. The discovery commands use the completed set as the selected set when no selected code is supplied, and a supplied selected set must contain every completed course. Only the chosen list supplies the basis courses, and the next-course report echoes all three input sets.

Prerequisites accepts excluded courses and the two category toggles. Each excluded course appears in the drawing while the calculation routes around it, and excluding the opened root blocks the whole request. The recommended and inferred toggles each add their category to the drawing and to the calculation, and the two are independent.

Prerequisites also marks drawn boxes through completed-node and excluded-node keys. Each value is one current graph-box key in the form `s:<owner>:d:<24 hex>`, whose last part is 24 lowercase hexadecimal digits, and the graph report's drawing carries the key of each module box as that box's node identity. A value of another shape fails the command before it opens the database, with `completed node key '<key>' is not a current graph-box key (s:<owner>:d:<24 hex>)`, or the same message naming `excluded`.

A key marks one drawn module box as met or excluded in the calculation, and the mark applies to every requirement that box stands for. It changes neither the completed set nor the selected set. Exclusion wins when both options name the same box, and a key that names any other box marks nothing. The graph report and the route result take the two options alike.

The mode option chooses whether a next course needs every prerequisite or any one of them, and it defaults to requiring every one. The category toggles are off by default.

## The graph and the route

`scripts/prerequisites.py` prints the prerequisite graph report unless `--route` is given, and `--route` prints the minimum-new-credit result instead. The graph report describes the drawing and the calculation structure without any node state, and the route result is separate.

The route command runs the shared TypeScript solver through Node, so its bundle is prepared once with `npm --prefix web run solver:build`. A missing bundle fails the command with the build instruction, and one invocation prints exactly one of the two results. The graph report carries no route result, and the route result carries no drawing graph.

Both operations compile one solver structure for the root, so the drawing and the calculation cannot describe different requirement sets. A script caller passes neither the drawing limit nor the compile limit, so the graph report always carries a drawing and is not refused by either configured limit. The web graph route applies both configured limits. [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md) and [Minimum route](/docs/backend/prerequisites/minimum-route.md) describe the two operations.

## Usage

```bash
uv run python scripts/search.py "data structures" --display-language en --active-only
uv run python scripts/module_search.py "data science" --display-language en
uv run python scripts/admin.py coverage embedding --role selected
uv run python scripts/mock_data.py load
```
