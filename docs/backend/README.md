# Backend

The backend prepares the official catalogue, derives text, vectors, and inferred prerequisites from it, and serves read-only course data.

## What the backend owns

Each curriculum processing subject works on a curriculum PostgreSQL database with pgvector. The Selected and Working dataset roles name two separate databases of that kind.

Each database holds the official catalogue, the teaching text and its translations, the embedding chunks with their vectors, and the inferred prerequisites and equivalence groups. The preparation stages write Working, and the web server reads Selected. A bootstrap state root with neither pointer serves its configured database, and Working exists only after a dataset copy or a dataset return.

The settings that name the dataset roles, reach the embedding service, and configure each stage live in the subsystem files under `config/`. [Configuration](/docs/backend/configuration.md) describes them.

A separate feedback application store holds anonymous feedback submissions, their attachment metadata, their explicit publication choice and their current publication state. It has its own PostgreSQL connection, metadata and migration chain, and shares no table or dataset lifecycle with the curriculum database.

A separately scheduled sender makes at most one feedback publication attempt per activation through the mapped issue fields. It records the created link or safe failure. [Feedback publication](/docs/backend/feedback-publication.md) and [Feedback publication states](/docs/backend/feedback-publication-states.md) describe that operation, and [Tables and migrations](/docs/backend/catalogue/tables-and-migrations.md#the-feedback-application-store-schema) describes both schemas.

## The catalogue and its derived data

[Catalogue](/docs/backend/catalogue/README.md) covers how the public curriculum source becomes official courses, modules, versions, and rules, and how one representative version and one official structure projection follow from that catalogue. [Text and vectors](/docs/backend/text-and-vectors/README.md) covers the effective text of a representative version, the translations stored beside the official text, and the chunk vectors that every similarity read measures.

## The reads over the prepared data

[Search and discovery](/docs/backend/search-and-discovery/README.md) covers query search, the comparison of two chosen courses, and the discovery of next courses and recommendations from a chosen basis. [Prerequisites](/docs/backend/prerequisites/README.md) covers the compiled solver structure, the graph, and the minimum route that the browser calculates from the graph report.

[Inference processing](/docs/backend/inference/README.md) covers the inference stage and the selected official prompt fields that the request also carries. The stage runs on the worker and reads effective teaching text with a language model to propose inferred prerequisites and equivalence groups apart from the official catalogue.

The measurements behind those reads are collected in [Experiments](/docs/experiments/README.md).

## The read interface

The web server answers a fixed set of routes and reads over the prepared data:

- thirteen dataset read routes
- one feature read that reports the site's three feature switches, the serving dataset identity, its configured `instance_key` and display label, the configured university names and source attribution, the assumed course credits and the study-plan import script and formats
- the feedback definition read and submission write

Every dataset read reports that identity beside its own report. The three catalogue routes serve the retained full official catalogue, filter-options and plan-key artifacts that the browser narrows locally, and the structure route reads several roots in one batch. [Interfaces](/docs/backend/interfaces/README.md) describes them.

The administration backend is a separate package with its own process and its own routes, described in [Administration backend](/docs/backend/interfaces/admin-backend.md).
