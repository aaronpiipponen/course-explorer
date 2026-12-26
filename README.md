<p align="center">
  <img src="/docs/brand/logo.png" alt="course-explorer" width="480">
</p>

<p align="center">
  A search and comparison tool over one university's public course catalogue, with the prerequisite chains drawn out.
</p>

<p align="center">
  The site runs at <a href="https://course-explorer.duckdns.org/">course-explorer.duckdns.org</a>, with its <a href="https://course-explorer.duckdns.org/docs">documentation</a> at the same address, and it serves Tampere University curriculum data.
</p>

<p align="center">
  <a href="https://github.com/aaronpiipponen/course-explorer/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/aaronpiipponen/course-explorer/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-3fa"></a>
  <a href="https://github.com/aaronpiipponen/course-explorer/releases"><img alt="Version" src="https://img.shields.io/github/v/tag/aaronpiipponen/course-explorer?label=version"></a>
</p>

---

**Contents**

- [Why it exists](#why-it-exists)
- [What exists in the project](#what-exists-in-the-project)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Data and limits](#data-and-limits)
- [Run your own copy](#run-your-own-copy)
- [License](#license)

## Why it exists

A student choosing courses has to answer questions the public curriculum leaves open: which courses cover this topic, do two courses with similar names teach the same thing, what does this course actually require, what is the shortest route to a degree that avoids repeating credits, and what can be studied after this. Each instance presents one university from one public curriculum source and answers those questions over that catalogue.

The official curriculum, the derived teaching text, the stored vectors and the inferred prerequisites stay distinguishable, so a result the analysis produced is never shown as the university's own claim. The site reads the catalogue and never changes it. Only an operator does the expensive data preparation.

## What exists in the project

These are the key implementations of the project:

- **[Browser app](https://course-explorer.duckdns.org/docs/browser-app)**: five tabs for search, comparison, prerequisites, discovery and study structure that share one study plan saved in the browser.
- **[Read-only web server](https://course-explorer.duckdns.org/docs/web-api)**: serves prepared course data and precomputed search files through read-only routes, with per-site feature switches and shared caches. It never writes course data or reaches the model worker.
- **[Admission control](https://course-explorer.duckdns.org/docs/admission-control)**: protects the server under load by classifying requests, watching host CPU load, queuing heavy work and spreading it across server processes.
- **C++ libraries and PostgreSQL extension**: the C++ libraries build the [prerequisite graph](https://course-explorer.duckdns.org/docs/prerequisite-graph), support [typo-tolerant course-name search](https://course-explorer.duckdns.org/docs/search) and rank [recommendations](https://course-explorer.duckdns.org/docs/recommendations). A PostgreSQL extension provides [exact meaning-based search](https://course-explorer.duckdns.org/docs/search).
- **[Minimum-route solver](https://course-explorer.duckdns.org/docs/minimum-route)**: finds the extra courses needed to meet a course's prerequisites with the fewest additional credits. One shared TypeScript solver runs in the browser and from the command line.
- **[Preparation pipeline and remote workers](https://course-explorer.duckdns.org/docs/stage-lifecycle)**: four resumable stages with checkpoints: importing university course data, translating course text, building search vectors and inferring prerequisites. The model stages can run on a [separate worker](https://course-explorer.duckdns.org/docs/worker-sessions).
- **[Prerequisite inference](https://course-explorer.duckdns.org/docs/inference)**: local AI models infer prerequisites and groups of equivalent courses from course descriptions without seeing the university's official prerequisite rules. Results are validated and stored separately from official data.
- **[Administration console](https://course-explorer.duckdns.org/docs/admin-console)**: a separate password-protected app and backend that runs a fixed set of administrative commands, with sessions, request-forgery protection, lockout and a [command log](https://course-explorer.duckdns.org/docs/admin-console-access).
- **[Documentation wiki](https://course-explorer.duckdns.org/docs/documentation-wiki)**: the project documentation compiled into the app at build time, with search and static pages that work without JavaScript.
- **[Development logs](https://course-explorer.duckdns.org/docs/experiments)**: the experiment runs behind the system's choices, with charts, failed approaches and open questions.

## Features

The app has five tabs that share one browser-local study plan.

> [!NOTE]
> A site serves only the features its operator enables, so a copy may show fewer tabs than the screenshots here.

### Search

A student arrives with a topic, a course code or a half-remembered name, and needs the courses that match it. One query searches codes, names and meaning, and the same tab answers for modules and degree programmes.

![Search tab with the Courses and Modules and programmes switch above one course that matched by substring, fuzzy and semantic search, each shown as a match source](/docs/screenshots/search-results.png)

[Searching courses and modules](https://course-explorer.duckdns.org/docs/guide-search) · [Search](https://course-explorer.duckdns.org/docs/search)

### Compare

Two courses that sound alike can teach different things, so the tab sets them side by side and shows where their teaching text overlaps and where each one adds content the other lacks, with one verdict for the pair.

![Compare tab with two courses, the verdict Loosely related and five percentage meters](/docs/screenshots/compare-meters.png)

[Comparing two courses](https://course-explorer.duckdns.org/docs/guide-compare) · [Comparison](https://course-explorer.duckdns.org/docs/comparison)

### Prerequisites

A course's entry requirements decide whether a plan is possible, so the tab draws the official AND and OR structure over the courses a student has completed or selected, shows prerequisites found by analysis separately, and calculates the route that needs the fewest new credits.

![The prerequisite graph with the minimum route highlighted, its new credits and the exact result shown](/docs/screenshots/minimum-route.png)

[Exploring prerequisites](https://course-explorer.duckdns.org/docs/guide-prerequisites) · [Prerequisite graph](https://course-explorer.duckdns.org/docs/prerequisite-graph)

### Discover

A plan is only as useful as the next course on it, so the lists start from what a student has completed, selected or chosen by hand. Two rank courses and modules by similarity to those studies, and one shows the courses whose prerequisites they cover.

![Discover tab in the Partly covered mode, with a basis of three completed courses and two next-course rows that each carry a Required meter](/docs/screenshots/discover-next-courses.png)

[Discovering courses](https://course-explorer.duckdns.org/docs/guide-discover) · [Recommendations](https://course-explorer.duckdns.org/docs/recommendations)

### Structure of studies

A degree is a set of programmes and choices, so the tab holds the official structure of each programme with its credit totals, and a student places courses and marks them complete in one plan that can be edited to match their own.

![Structure of studies tab with a programme that holds a completed course and a nested module, the Add programme row, and one course under Unplaced studies](/docs/screenshots/structure-of-studies.png)

[Structure of studies](https://course-explorer.duckdns.org/docs/guide-structure) · [Catalogue structure of studies](https://course-explorer.duckdns.org/docs/study-structure)

### Profiles and language

A student tries more than one plan and reads the interface in one of two languages, so profiles keep several plans in the browser and the language switch sets both the interface wording and the official course and module names. The profile menu also exports one profile or all saved data as a file and imports it again, for transfer between browsers or backup.

<p align="center">
  <img src="/docs/screenshots/profile-controls.png" alt="The profile panel lists My plan and Alternative plan with their selected and completed counts, above the New profile control and the Save a copy form, the import area and the Copy import script and Export controls" width="420">
</p>

[Profiles and language](https://course-explorer.duckdns.org/docs/guide-profiles) · [Browser app](https://course-explorer.duckdns.org/docs/browser-app)

### Study plan import

A plan already written in Sisu or Peppi should not be typed again. Saving the open plan page from the browser is the simplest way in: right-click it, choose **Save as**, keep **Webpage, Complete**, and drop the file on the **Import** area of the profile menu. A Sisu plan can also be printed to PDF and imported the same way. The profile menu also offers a script, which reads the open plan page and downloads one capture file.

> [!WARNING]
> A saved plan page, a plan PDF and an exported profile hold personal study data. Keep the file to yourself.

[Importing a study plan](https://course-explorer.duckdns.org/docs/guide-study-plan-import) · [Importing a Sisu plan](https://course-explorer.duckdns.org/docs/guide-sisu-import) · [Importing a Peppi plan](https://course-explorer.duckdns.org/docs/guide-peppi-import)

### Feedback

The site runs for one operator, so a visitor needs one anonymous way to report a problem or ask for a change. The **Feedback** button beside **Docs** opens a form for anonymous feedback with optional images, and the site saves every submission. The form also offers to publish a submission as an issue in the GitHub repository the site configures.

[Sending feedback](https://course-explorer.duckdns.org/docs/guide-feedback) · [Feedback page](https://course-explorer.duckdns.org/docs/feedback-page)

### Administration console

Preparing the data is the operator's job, so it runs in a separate signed-in application rather than in the site a student uses. The console reports the serving state, runs the preparation stages, records inference decisions, reads logs and usage, and manages configuration, datasets, backups and the saved feedback. Its backend and frontend are separate from the public app, and it runs the same fixed administration commands the command line exposes.

![The administration console on the Dashboard tab, with the six tabs above the serving state, website, host, database and embedding runtime panels](/docs/screenshots/admin-console-dashboard.png)

[Administration console](https://course-explorer.duckdns.org/docs/admin-console)

### Documentation

Every tab has a guide, every mechanism a technical page and every measured decision a development log, because a reader who wants the reason behind one sentence of this page should find it without reading the source. The pages are compiled into the app at build time, so the **Docs** button on the site and the pages at [course-explorer.duckdns.org/docs](https://course-explorer.duckdns.org/docs) read the same text as `docs/` in this repository. Start at the [documentation home](https://course-explorer.duckdns.org/docs), or open [Searching courses and modules](https://course-explorer.duckdns.org/docs/guide-search) for a tab and [Search](https://course-explorer.duckdns.org/docs/search) for the mechanism behind it.

The development logs record what the project measured to choose its approach: which matcher, model, storage shape or worker count to use, what was compared against what, the result that stands, and the questions that have no measurement. [The logs](https://course-explorer.duckdns.org/docs/experiments) group into [inference](https://course-explorer.duckdns.org/docs/inference-experiments), [search and translation](https://course-explorer.duckdns.org/docs/search-and-translation-experiments), [recommendations](https://course-explorer.duckdns.org/docs/recommendations-experiments), [graph and route algorithms](https://course-explorer.duckdns.org/docs/graph-and-route-experiments) and [runtime, storage and serving](https://course-explorer.duckdns.org/docs/runtime-storage-and-serving-experiments).

## Tech stack

| Layer | Technology | Role |
|---|---|---|
| Browser app | React 19.3, TypeScript 7.0, Vite 8.3 | The five tabs, the plan in `localStorage` and the compiled documentation reader. |
| Web server | Python 3.14, FastAPI 0.162, Starlette 1.10, Uvicorn 0.54 | The read-only API, the document routes and the front router. |
| Data | PostgreSQL 18, pgvector 0.8.6, exact-search extension, SQLAlchemy 2.1, Alembic 1.20 | The official catalogue, the derived text, the vectors, the Working and Selected datasets and the exact semantic search extension. |
| Search and analysis | NumPy 2.5, RapidFuzz 3.14, C++ serving libraries, TypeScript route solver | Exact, substring, fuzzy and semantic matching, native prerequisite compilation, the comparison meters and the shared route solver. |
| Preparation pipeline | Python 3.14, llama.cpp with `BAAI/bge-m3` | The four offline stages, with translation and inference on a separate worker. |
| Administration console | React 19.3, TypeScript 7.0, Vite 8.3 | The signed-in surface over the fixed administration commands. |

## Architecture

The preparation path writes the served database, and the web server reads it for the browser app.

![The public curriculum source feeds the four preparation stages, and the administration console and command above them run those stages. Ingestion, embedding and the copy the worker returns write the Working dataset, which copies to Selected, and Selected builds the serving artifacts the web server opens for the browser app and its local study plan. The web server embeds a query through the embedding service and stores a feedback submission in the feedback store, which the sender publishes from.](/docs/diagrams/architecture-overview.svg)

Python services and the C++ serving libraries own behavior, one shared TypeScript solver calculates the minimum route in the browser worker and through Node, PostgreSQL with pgvector and its exact-search extension stores and scans the prepared state, and Alembic owns schema changes. The browser app is a read-only client of the API, and the resumable offline pipeline, with translation and inference on a separate worker, runs outside the request path, so the site only reads what an operator prepared.

### Repository layout

- [`src/course_explorer/`](/src/course_explorer/): domain, ingestion, search, inference and persistence services.
- [`src/course_explorer_admin/`](/src/course_explorer_admin/): the administration command, with the operator menu, the four preparation stages and their lifecycle.
- [`src/course_explorer_web/`](/src/course_explorer_web/): the read-only FastAPI application that serves the browser application and its endpoints.
- [`src/course_explorer_admin_web/`](/src/course_explorer_admin_web/): the separate signed-in administration backend that runs the fixed commands for the console.
- [`native/`](/native/): the C++ libraries the Python services load: the prerequisite graph compiler and its drawing projection, the fuzzy name lookup scorer and the recommendation scorer.
- [`docker/`](/docker/): the PostgreSQL image with the exact-search extension, the native library build and the server and worker images.
- [`scripts/`](/scripts/): the administration command, the host bootstrap, the worker install, the example data loader, the native build and the thin command-line adapters over the read commands.
- [`web/`](/web/): the React, TypeScript and Vite browser application.
- [`admin-web/`](/admin-web/): the React, TypeScript and Vite administration console.

## Data and limits

- Official facts come from the configured university's public curriculum source, read through its Sisu Kori API, its Peppi legacy or Peppi PSG public JSON API, or its Peppi guide pages. Machine translations and inferred prerequisites are derived information, marked as such in the interface.
- Prerequisite inference runs separately from the website, on a model hosted by whoever operates the project. The website only shows the results.
- One browser `localStorage` store holds the profiles, so they live in the browser that created them.
- The application reads the catalogue without changing it and starts no ingestion, translation, embedding or inference. A feedback submission is stored in the site's separate feedback store.

> [!IMPORTANT]
> The interface does not establish enrollment eligibility, and its analysis is not verified by the university.

## Run your own copy

Requirements:

- Docker Engine with the Docker Compose plugin, and an account that can write `/var/run/docker.sock`. The account joins the `docker` group, and a login session started after that carries the group.
- Git.
- A checkout of this repository. The example workflow writes `INSTANCE_KEY` into `config/web.toml`, the one university instance the site presents, from the tracked university table in `universities.toml` at the repository root, and each container and volume derives from that key. The key also selects the university's public curriculum source and course-page address.
- Internet access for the image builds and the model file. [Installation](/docs/getting-started/installation.md) lists the addresses they reach.

> [!WARNING]
> Access to the Docker socket is root-equivalent access to the host. Run the stack on a machine you control.

The site image carries Python, the locked dependencies and the `libpq` and `libstdc++` libraries, and the administration image carries those and the headless browser. Operating a copy needs no host interpreter, Node installation, compiler or native library. Working on the code needs the development toolchain: a CPython 3.14.3 interpreter that exposes `os.memfd_create`, [uv](https://docs.astral.sh/uv/), Node.js `^22.22.2 || >=24.15.0` with npm, and the Chromium cache that `uv run playwright install chromium --only-shell` prepares. [Local checks](/docs/testing/local-checks.md) runs that toolchain.

1. Clone the checkout and enter it.

   ```bash
   git clone https://github.com/aaronpiipponen/course-explorer.git
   cd course-explorer
   ```

2. Run the example setup through the bootstrap.

   ```bash
   scripts/self-host.sh example
   ```

   The bootstrap builds the administration image, runs the workflow inside it, and leaves the site, the administration backend and the database and embedding services running under the Compose restart policy. The workflow writes the working configuration, both database passwords and the administration account, migrates and loads the example dataset, prepares the feedback application store, and proves both backends. [First-run installation reference](/docs/operations/first-run-setup.md#the-example-prompts) lists every prompt.

> [!TIP]
> The install also takes its answers from one file. [The machine input](/docs/operations/first-run-setup.md#the-machine-input) gives the non-interactive form of the command.

3. Open the address the workflow prints.

The worker is optional. Ingestion and embedding run on the server, and the example site serves without a worker, which adds machine-translated teaching text and inferred prerequisites. [A Windows WSL worker](/docs/getting-started/worker-wsl.md) and [a Linux worker](/docs/getting-started/worker-linux.md) install one.

The courses, modules, prerequisites and structure rules of the example setup are invented, and its embedding vectors are bundled with it, so the import runs no embedding stage and the workflow only downloads the pinned model that the embedding service loads. To serve real curriculum data, run `scripts/self-host.sh real-database` after the example setup. It creates one empty Selected database and builds its serving artifacts on the same checkout. [Self-hosting](/docs/getting-started/self-hosting.md) describes the services, the reverse proxy and the maintenance commands.

The lint, Python, database, browser application and console checks for a local checkout are in [Local checks](/docs/testing/local-checks.md).

## License

This project is licensed under the MIT License. See [`LICENSE`](/LICENSE).

## Independent project

This is an independent project. It is not affiliated with, endorsed by, or connected to any university. University curriculum data and other university material are not covered by this project's software license and are subject to their own terms. The example dataset in `data/mock/` is invented for this project and is not university data.
