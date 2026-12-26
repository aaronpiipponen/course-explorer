# Interfaces

The interfaces chapter covers the HTTP read surface, the command line, the administration backend, and the processes the images start.

## The HTTP read surface

The web server serves the browser application and answers thirteen fixed dataset reads and one feature read under `/api/`. The application's `/docs` address opens the documentation index, and each `/docs/<id>` address opens one page.

All thirteen dataset routes answer a POST request with a closed JSON body. Ten delegate once to one package command and return that command's report with the serving dataset identity. A database-backed command receives the serving connection. Module search, recommendations and recommended modules have no connection: they read the preloaded projection and the opened artifact stores.

The catalogue, filter-options and plan-key routes serve the current build's retained catalogue, filter-options and plan-key bodies, with the identity appended.

The feature read reports the site's three serving switches, the serving dataset identity, and its configured `instance_key` and display label. It also reports the configured university names and source attribution, the assumed course credits, and the study-plan import script and formats. The feedback surface reads the feedback definition and stores one submission through the feedback service.

The browser sends its state as request inputs. No route writes authoritative catalogue or user data, starts a stage, or reaches the worker. [Web API](/docs/backend/interfaces/web-api.md) lists the routes and the failure outcomes. [Web routes](/docs/backend/interfaces/web-routes.md) describes the application and its request models, [Serving state](/docs/backend/interfaces/serving-state.md) the retained state its requests read, [Web supervisor](/docs/backend/interfaces/web-supervisor.md) the supervisor that starts it, and [Front router](/docs/backend/interfaces/front-router.md) the front router that admits and records each request.

With `ADMISSION_ENABLED` true in `config/admission.toml`, the front router gives each POST to one of the fourteen API read routes a free, light or heavy class before it forwards the read. With it off, only that classification is skipped: the request body bound applies and the feedback paths keep their own allowance. [Admission control](/docs/backend/interfaces/admission-control.md) states the bounds, the regimes and the refusals an operator relies on, and [Admission policy arithmetic](/docs/backend/interfaces/admission-policy.md) holds the cost curves and the arithmetic behind those bounds.

The measurements of the serving path are collected in [Runtime, storage and serving experiments](/docs/experiments/runtime-storage-and-serving/README.md).

## The command line

The feature read scripts call package commands and print one JSON report each. The administration command runs the operator menu and the machine commands that enroll a dataset, prepare the worker, run the stages and report coverage. The example data loader fills the invented dataset, and the site and administration images start their own processes from a module command.

[Command line](/docs/backend/interfaces/command-line.md) describes the read scripts and their inputs. [Administration commands](/docs/backend/interfaces/administration-commands.md) describes the administration command and its operations, [Self-host and deploy commands](/docs/backend/interfaces/self-host-and-deploy-commands.md) the setup workflows, the deployment and the serving artifact build, and [Command adapters](/docs/backend/interfaces/command-adapters.md) the delegation.

## Command ownership and the browser boundary

A dataset read surface accepts one input shape and calls one owner once, so a rule lives in a package command. Seven of the thirteen dataset HTTP reads answer a command that also has a script adapter.

- The catalogue, filter-options and plan-key routes serve the retained artifacts and run no command.
- The structure read answers a batch command whose single-root form has the script adapter.
- The summary read and the Prerequisites covered read each answer a command with no script adapter.
- The feature read runs no command.

The feedback surface reads the feedback definition and hands one submission to the feedback service, and the administration backend runs fixed commands over it. The administration rebuild runs one build and then queues one restart.

The user state belongs to the browser and reaches the server only as the inputs of one request. [System boundaries](/docs/architecture/boundaries.md) and [Configuration](/docs/backend/configuration.md) describe the settings each surface reads.

## The administration backend

The administration backend is a third surface with its own package, its own configuration, its own process and its own React application build. It serves the three authentication routes, admits a request before any handler runs, and runs the fixed administration commands over the services the operator menu already reaches.

Its authentication, its sessions, its administration lock and its command log belong to it alone, and the course-exploration web package holds no administration route, file or import.

- A read-only request for the built console shell or a built asset needs no session.
- `GET /auth/session` reuses the session of its cookie or creates an anonymous one within a [server-wide creation limit](/docs/operations/admin-console/access-and-records.md#the-anonymous-session-creation-limit), which answers `429` while the limit is spent.
- `POST /auth/login` needs a live session of any kind, and the request carries that session's CSRF token.
- Every other address and every action needs an authenticated live session.

[Administration backend](/docs/backend/interfaces/admin-backend.md) describes the routes, the admission order, the session and lock state, and the fixed runner. [Administration console code](/docs/frontend/admin-console.md) describes the separate console build.
