# Text and vectors

The teaching text of each representative version becomes effective text and the overlapping chunk vectors that every similarity read measures.

## Official text and stored translations

Official text is the teaching text as the university publishes it. It is stored with the exact course version, as one cell per version, official field and official language.

A translation is stored apart from the official text. One row holds one version, field and target language, with the hash of the source text it was made from.

The university map's translation priority map is the sole accepted-pair list. A translation is effective only for a mapped target whose listed source matches the official text. Official text always takes precedence. An accepted translation whose recorded source text differs from the official text is stale. It is reported and never used. A stored row outside the accepted pairs is kept, but it contributes no effective text.

[Teaching text and effective text](/docs/backend/text-and-vectors/teaching-text.md) describes the resolution, the configured official languages and the display fallback, and [Translation](/docs/backend/text-and-vectors/translation.md) describes the remote stage that fills the missing cells on the worker. [Translation stage](/docs/backend/text-and-vectors/translation-stage.md) describes the selector, the provider request contract and the resumable output of that stage.

## Effective text

A cell's effective text is the official text when the version holds one. Otherwise it is a translation accepted by the translation priority map that is not stale. Otherwise it is nothing. Each teaching field resolves its own cell for each configured official language of a representative version. The embedding stage reads those cells, and the coverage report counts them. [Teaching text store](/docs/backend/text-and-vectors/teaching-text-store.md) describes the derived table and the one import that writes it.

## Chunks and vectors

The embedding stage splits the effective text of each representative version into overlapping chunks. It stores one vector per chunk, with the chunk's lifecycle state and the identity of its inputs. A vector has 1024 components. A read uses only completed chunks written under the embedding configuration in force.

On a site that serves the embedding features, two hub files hold the means that center every similarity measurement. One centroid row per represented course holds the recommendation prefilter point. [Embeddings](/docs/backend/text-and-vectors/embeddings.md) describes the service, the generation run, the hubs, the centroids and the keys that pin the runtime.

The provider contract, the chunk assembly, the reconciliation, and the hub arithmetic are described in [Embedding generation](/docs/backend/text-and-vectors/embedding-generation.md), and the build that turns the stored vectors into the embedding serving files and derived tables in [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md).

The translation and semantic retrieval measurements behind those vectors are recorded in [Machine translation as retrieval-preserving transformation](/docs/experiments/search-and-translation/translation-and-retrieval.md) and [Exact and approximate semantic retrieval](/docs/experiments/search-and-translation/semantic-retrieval.md).
