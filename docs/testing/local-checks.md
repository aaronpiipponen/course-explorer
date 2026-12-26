# Local checks

This page lists the exact lint, Python, PostgreSQL and frontend commands for a local checkout.

## Checks at a glance

| Check | Covers | Command | Needs |
|---|---|---|---|
| Lint and format | Ruff lint, Ruff format, whitespace errors and generated web types | `uv run ruff check .`, `uv run ruff format --check .`, `git diff --check`, `uv run python scripts/generate_web_types.py --check` | The locked Python environment, and Git for `git diff --check` |
| Network-free Python suite | Python tests outside the integration, live and slow groups | `uv run pytest` | The locked Python environment, the web dependencies, and the built native libraries and fixture library |
| PostgreSQL selection | Integration tests against a disposable pgvector service | `scripts/run-integration.sh` | Docker Engine with the Compose plugin, `python3` and the materialized working files |
| Browser app checks | Typecheck, Vitest, wiki tests, format check and build | `npm --prefix web run typecheck`, `npm --prefix web run test`, `npm --prefix web run format:check`, `npm --prefix web run build` | The Node engine range, the web dependencies and the materialized working files |
| Administration console checks | Typecheck, Vitest, format check and build | `npm --prefix admin-web run typecheck`, `npm --prefix admin-web run test`, `npm --prefix admin-web run format:check`, `npm --prefix admin-web run build` | The Node engine range, the console dependencies and the materialized working files |
| Browser journeys | Five Node journeys in headless Chromium | `npm --prefix web run browser:test` | The built browser app, the built native libraries, the installed Playwright browser, a running PostgreSQL server and the materialized working files |

## Prerequisites

Python 3.14.3 is selected by `.python-version`, and the locked Python environment is installed with `uv sync --locked`. The browser app and the administration console declare the Node engine range `^22.22.2 || >=24.15.0` in their `package.json` files, and each app is installed from its own lock file with `npm --prefix <app> ci --no-audit --no-fund`.

Each check needs these tools and files:

- **Lint and format checks:** the locked Python environment, and Git for `git diff --check`.
- **Network-free Python suite:** the locked Python environment, the web dependencies, and the built native serving libraries and test-only fixture library. The session fixture `solver_bundle` in `tests/conftest.py` runs `npm --prefix web run solver:build` before a test that needs the Node machine route, so install the web dependencies before the Python suite. The suite also loads the native serving libraries and the test-only fixture library, so build them once with the fixture target:

  ```bash
  ./.venv/bin/python scripts/build_native.py --fixtures
  ```

  `scripts/build_native.py` builds the native libraries inside `docker/native/Dockerfile` through a `sudo docker` command, so it needs Docker Engine with the Compose plugin and an account that can run Docker through `sudo`.
- **PostgreSQL selection:** Docker Engine with the Compose plugin through the Compose bridge, `python3`, and the materialized working files. `scripts/run-integration.sh` and the Compose bridge build and run database services through Docker, and `scripts/run-integration.sh` calls `python3` for its temporary project name and free port.
- **Browser app and console checks:** each app's installed dependencies and the materialized working files. The web build compiles the pages selected by `config/wiki.json`. Every page it lists and every local image those pages reference must exist in the checkout. The wiki build test builds temporary repository trees of its own.
- **Browser journeys:** the materialized working files, the built browser app, the built native libraries, the installed Playwright browser and a running PostgreSQL server at the configured `POSTGRES_HOST` and `POSTGRES_PORT` whose `POSTGRES_USER` may create and drop databases. The integration script removes its disposable database service when it ends, so the journeys use a separate running database service.

The web build and the integration script read working copies that a fresh clone does not carry. On a fresh clone, materialize them from the tracked examples. A checkout that already serves a site has these files, and the commands would overwrite its settings, so skip them there.

```bash
mkdir -p config
cp examples/config/*.toml config/
cp examples/config/wiki.json config/wiki.json
cp examples/config/feedback-form.json config/feedback-form.json
cp examples/docker-compose.yml docker-compose.yml
```

The integration script and the Compose commands read `config/*.toml` and `docker-compose.yml` through the Compose bridge. The Compose commands use the wrapper described in [The Compose environment file](/docs/backend/configuration.md#the-compose-environment-file).

## Lint and format checks

```bash
uv run ruff check .
uv run ruff format --check .
git diff --check
uv run python scripts/generate_web_types.py --check
```

Ruff reads the configuration in `pyproject.toml`. `git diff --check` reports whitespace errors in the working tree. `scripts/generate_web_types.py --check` fails when `web/src/api/generated.ts` differs from the types generated from the served models, and `uv run python scripts/generate_web_types.py` rewrites the file.

## Network-free Python suite

```bash
uv run pytest
```

`pyproject.toml` selects `not integration and not live and not slow`. An ordinary test receives the committed example values as its settings environment, and [Testing](/docs/testing/README.md#python-services-and-domain) states the fixture's two template placeholders and the synthetic passwords `settings_factory` uses. The suite builds the Node solver bundle from the installed web dependencies.

## PostgreSQL selection

```bash
scripts/run-integration.sh
```

The script runs the selection without its `slow` and `live` groups unless an argument selects them. The opt-in live Kori test selects the highest academic year inside the configured instance's mapped interval and enumerates that period alone.

The PostgreSQL selection runs from any worktree against a disposable pgvector service of its own Compose project. The run script `scripts/run-integration.sh` generates that project's name, a free loopback port and two passwords, builds its database image, starts its database service, runs the selection and removes the project with its volume and image. The script reads no environment file and names no other Compose project, so it never reaches the site's containers or database volume.

A local integration run receives its connection from the disposable service the run script starts: `POSTGRES_HOST` and `POSTGRES_USER` from `config/database.toml`, the free loopback `POSTGRES_PORT` the script exports, and the password it generates. A value exported under `POSTGRES_PASSWORD` wins over both files, because the integration selection reads its password once through the owning settings loader before the temporary repository root is bound.

Ordinary tests read the example configuration instead. The connection values are consumed by the owning settings loader and the database client.

The role in the Compose file is `course_explorer`, the `POSTGRES_USER` value in `examples/config/database.toml`. The script sets `POSTGRES_DB=course_explorer_test` and runs the selection. The `_database_session` fixture refuses a database name without the `_test` suffix, and [Testing](/docs/testing/README.md#python-services-and-domain) states how it truncates the mapped tables.

The script builds its own project's database image once, which takes a few minutes, and reuses the shared layer cache on each run after the first. It exports its own project name, port and two passwords, so no environment file supplies those values and it never names the site's Compose project. It removes the project with its volume and image when the run ends, and it prints no password.

The Compose bridge refuses `up`, `down`, `build`, `restart`, `stop` and `rm` on a project whose containers were started from another checkout. The reading verbs `config`, `ps`, `exec`, `logs` and `version` run as given. A worktree therefore cannot change the containers another checkout runs, and a worktree's own integration run reaches only its own project.

The session fixture `_database_session` in `tests/conftest.py` connects to the started service through the configured database settings and builds nothing.

The dataset database tests in `tests/admin/test_dataset_database.py` use `isolated_database_cluster`. That fixture sets its own `COMPOSE_PROJECT_NAME` and a free loopback `POSTGRES_PORT`. It builds the database image of its throwaway Compose project, starts that project from the built image, and removes the project's volume and image when the test ends. The project image carries the serving extension, and Docker reuses the shared layer cache.

The feedback tests and publication proofs need no GitHub credential, network call or real repository. [Testing](/docs/testing/README.md#python-services-and-domain) states the migrated disposable feedback application store and temporary attachment root they use and what they prove. The targeted command below bounds a schema change in the feedback application store or the curriculum database:

```bash
scripts/run-integration.sh tests/feedback tests/db/test_database_schema.py -m "integration and not slow and not live"
```

The command uses the raw test connection only to create and drop the generated application databases, and the tests read no feedback credential.

Narrow the selection to named integration tests when one repository or query changed. Run the whole integration selection for a schema or persistence change. `uv run pytest -m integration` adds the slow tests, and the live tests run only when their own environment variable enables them.

## Browser app checks

```bash
npm --prefix web run typecheck
npm --prefix web run test
npm --prefix web run format:check
npm --prefix web run build
```

`npm --prefix web run test` runs Vitest over `web/src/**/*.test.ts` and then the two wiki tests, `web/tools/wiki/build.test.mjs` and `web/tools/wiki/help-links.test.mjs`, with Node's test runner.

## Administration console checks

```bash
npm --prefix admin-web run typecheck
npm --prefix admin-web run test
npm --prefix admin-web run format:check
npm --prefix admin-web run build
```

`npm --prefix admin-web run test` runs Vitest over the console sources.

The web build compiles the wiki pages that `config/wiki.json` selects, and the console build compiles the console sources. Run the commands of an app when its own source changes. The rendered checks include the feedback form's publication choice in the web app and the feedback inbox's named local deletion in the console.

## Browser journeys

Start the database service through the Compose bridge with the working files materialized above:

```bash
export POSTGRES_PASSWORD=local-password
export FEEDBACK_POSTGRES_PASSWORD=local-feedback-password
uv run python -m course_explorer_admin.compose -- up -d --wait db
```

Install the locked browser and build the app once, from the checkout root:

```bash
npm --prefix web run browser:install
npm --prefix web run build
```

Run the browser journeys:

```bash
npm --prefix web run browser:test
```

The command runs all five Node journeys in headless Chromium and is separate from `npm --prefix web run test`. A positional listed basename runs one journey, for example:

```bash
npm --prefix web run browser:test -- browser-route.test.mjs
```

The runner reads the database host, port and user from `config/database.toml`, and the password from the process environment or the ignored environment file, through `load_raw_database_settings()`. The runner builds its database engines from those settings and passes the same values to the serving process.

The child serving process and the import read every other product setting from the committed example configuration, with the environment-only marker set so those reads open no runtime TOML or environment file.

The runner creates one database named `course_explorer_browser_<random hex>_test` on that server, applies the Alembic head and imports the example dataset from `data/mock/` through the real example-data loader in a temporary capture root. It serves the built app on an ephemeral loopback port and runs the Node journeys against that origin.

On completion or failure it stops the Node process and the app, drops exactly the database it created and removes its temporary files. A name without the `_test` suffix is refused before creation.

## Checks on every push and pull request

Each push to `main` and each pull request that targets it runs these checks in the repository's CI workflow. The workflow builds the native libraries with the test-only fixture library before the Python suite, and it builds the extension database image before it starts the Compose `db` service.

It runs `git diff --check HEAD^ HEAD` in place of `git diff --check`, and it runs `scripts/generate_web_types.py --check` before the browser app checks.

Before the server image builds, the browser app and console checks and the integration selection, it copies `examples/config/*.toml`, `examples/config/wiki.json`, `examples/config/feedback-form.json` and `examples/docker-compose.yml` into the checkout. Those steps therefore read the example configuration and Compose file.

It then starts the Compose `db` service with `POSTGRES_DB=course_explorer_test`, synthetic database passwords and its own Compose project name. The integration selection and the browser journeys run against that same database service and environment.
