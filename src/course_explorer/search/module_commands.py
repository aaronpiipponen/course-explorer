"""Process composition for module search and its caller-input validation boundary."""

from __future__ import annotations

from collections.abc import Collection, Sequence
from contextlib import ExitStack

import httpx

from course_explorer.config import (
    EmbeddingRuntimeSettings,
    SearchSettings,
    load_embedding_runtime_settings,
    load_search_settings,
)
from course_explorer.embeddings.query_cache import SharedQueryEmbeddingCache
from course_explorer.embeddings.shared_store import SharedServingStore
from course_explorer.search.commands import enter_query_embedding_provider, validate_search_inputs
from course_explorer.search.lookup import DisplayLanguage, ModuleLookupService
from course_explorer.search.module_search import (
    ModuleSearchReport,
    ModuleSearchService,
    ModuleSemanticSearch,
)
from course_explorer.search.projection import LookupProjection


def run_module_search_command(
    query: str,
    *,
    display_language: DisplayLanguage,
    semantic_min_score: float | None = None,
    fuzzy_min_score: float | None = None,
    include_semantic: bool = True,
    include_inactive: bool = True,
    search_settings: SearchSettings | None = None,
    embedding_settings: EmbeddingRuntimeSettings | None = None,
    hub: Sequence[float] | None = None,
    shared_store: SharedServingStore | None = None,
    projection: LookupProjection,
    inactive_only_versions: Collection[str],
    query_embedding_cache: SharedQueryEmbeddingCache | None = None,
    embedding_configuration_hash: str | None = None,
    embedding_client: httpx.Client | None = None,
) -> ModuleSearchReport:
    """Compose one module search over the lookup projection and the stored module vectors.

    The embedding provider receives a query-local projection of the embedding settings that carries
    the search policy for the one query embedding request. With ``include_semantic`` the opened
    artifact build's catalogue hub and shared store are required, and one comparison runs against the
    stored module version vectors. Without it the three lexical methods answer alone and the
    settings, the provider and the store are never touched. A supplied embedding client is the
    serving process's one client and is not closed here. A supplied embedding configuration identity
    answers the query cache key, and otherwise it is hashed from the settings. The search needs no
    database: the projection answers every lexical method.

    With ``include_inactive`` false, the matched versions in ``inactive_only_versions`` are left out
    before the report is built, and the tier order of the remaining versions stays as it was.
    """
    validate_search_inputs(
        query,
        display_language,
        semantic_min_score=semantic_min_score,
        fuzzy_min_score=fuzzy_min_score,
        semantic_key="module_semantic_search_min_score",
    )
    search_settings = search_settings or load_search_settings()
    module_lookup = ModuleLookupService(search_settings, projection=projection)
    with ExitStack() as stack:
        semantic_search: ModuleSemanticSearch | None = None
        if include_semantic:
            embedding_settings = embedding_settings or load_embedding_runtime_settings()
            if hub is None or shared_store is None:
                raise ValueError(
                    "semantic module search requires the serving artifact hub and store"
                )
            provider = enter_query_embedding_provider(
                stack,
                embedding_settings=embedding_settings,
                search_settings=search_settings,
                client=embedding_client,
                query_cache=query_embedding_cache,
                configuration_hash=embedding_configuration_hash,
            )
            semantic_search = ModuleSemanticSearch(
                provider,
                hub,
                shared_store.module_vectors,
                shared_store.module_version_ids,
                search_settings,
            )
        return ModuleSearchService(
            semantic_search, module_lookup, projection, search_settings
        ).search(
            query,
            display_language=display_language,
            semantic_min_score=semantic_min_score,
            fuzzy_min_score=fuzzy_min_score,
            excluded_versions=() if include_inactive else inactive_only_versions,
        )
