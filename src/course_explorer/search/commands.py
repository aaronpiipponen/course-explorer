"""Process composition for unified course search and its caller-input validation boundary."""

from __future__ import annotations

from collections.abc import Sequence
from contextlib import ExitStack
from typing import Annotated, get_args

import httpx
from pydantic import TypeAdapter, ValidationError
from sqlalchemy.orm import Session, sessionmaker

from course_explorer.config import (
    DatabaseSettings,
    EmbeddingRuntimeSettings,
    SearchSettings,
    load_database_settings,
    load_embedding_runtime_settings,
    load_search_settings,
)
from course_explorer.db.session import database_context as _database_context
from course_explorer.embeddings.generation import embedding_configuration_sha256
from course_explorer.embeddings.provider import EmbeddingProvider
from course_explorer.embeddings.query_cache import SharedQueryEmbeddingCache
from course_explorer.search.lookup import CourseLookupService, DisplayLanguage
from course_explorer.search.projection import LookupProjection
from course_explorer.search.repository import SemanticSearchRepository
from course_explorer.search.service import CourseSearchService
from course_explorer.search.unified import UnifiedCourseSearchService, UnifiedSearchReport

_SCORE_ADAPTERS = {
    key: TypeAdapter(Annotated[float, *SearchSettings.model_fields[key].metadata])
    for key in (
        "semantic_search_min_score",
        "module_semantic_search_min_score",
        "fuzzy_search_min_score",
    )
}


def validate_search_inputs(
    query: str,
    display_language: str,
    *,
    semantic_min_score: float | None,
    fuzzy_min_score: float | None,
    semantic_key: str = "semantic_search_min_score",
) -> None:
    """Raise ``ValueError`` for a blank query, an unknown language or an out-of-range threshold.

    ``semantic_key`` names the ``SearchSettings`` field whose range bounds the semantic threshold.
    """
    if not query.strip():
        raise ValueError("search query must be nonblank")
    if display_language not in get_args(DisplayLanguage):
        raise ValueError(f"display_language must be one of {get_args(DisplayLanguage)}")
    try:
        if semantic_min_score is not None:
            _SCORE_ADAPTERS[semantic_key].validate_python(semantic_min_score)
        if fuzzy_min_score is not None:
            _SCORE_ADAPTERS["fuzzy_search_min_score"].validate_python(fuzzy_min_score)
    except ValidationError as exc:
        raise ValueError(str(exc)) from exc


def enter_query_embedding_provider(
    stack: ExitStack,
    *,
    embedding_settings: EmbeddingRuntimeSettings,
    search_settings: SearchSettings,
    client: httpx.Client | None,
    query_cache: SharedQueryEmbeddingCache | None,
    configuration_hash: str | None,
) -> EmbeddingProvider:
    """Open the provider of one query embedding request on the stack and return it.

    The provider receives a query-local projection of the embedding settings that carries the
    search timeout and attempts. A supplied cache is keyed by the supplied configuration identity,
    or by one hashed from the settings.
    """
    query_embedding_settings = embedding_settings.model_copy(
        update={
            "embedding_request_timeout_seconds": (
                search_settings.search_embedding_request_timeout_seconds
            ),
            "embedding_max_attempts": search_settings.search_embedding_max_attempts,
        }
    )
    cache_configuration = (
        None
        if query_cache is None
        else (configuration_hash or embedding_configuration_sha256(embedding_settings))
    )
    return stack.enter_context(
        EmbeddingProvider(
            query_embedding_settings,
            client=client,
            query_cache=query_cache,
            cache_configuration=cache_configuration,
        )
    )


def run_search_command(
    query: str,
    *,
    display_language: DisplayLanguage,
    semantic_min_score: float | None = None,
    fuzzy_min_score: float | None = None,
    include_inactive: bool = True,
    include_semantic: bool = True,
    database_settings: DatabaseSettings | None = None,
    search_settings: SearchSettings | None = None,
    embedding_settings: EmbeddingRuntimeSettings | None = None,
    hub: Sequence[float] | None = None,
    projection: LookupProjection,
    search_group_count: int | None = None,
    search_active_group_scope: int | None = None,
    query_embedding_cache: SharedQueryEmbeddingCache | None = None,
    embedding_configuration_hash: str | None = None,
    embedding_client: httpx.Client | None = None,
    session_factory: sessionmaker[Session] | None = None,
) -> UnifiedSearchReport:
    """Compose one unified search over the match services, the shared repositories, and provider.

    The embedding provider receives a query-local projection of the embedding settings that carries
    the search policy for the one query embedding request. The hub is the opened serving artifact
    build's catalogue hub, and it is required with semantic search, together with the serving
    artifact group count and active group scope. An ``include_semantic`` of
    ``False`` serves the three lexical methods alone: the embedding settings, the semantic
    repository and the provider are never built, and the unified owner receives no semantic
    service. The lexical branch opens no database context and creates no engine, and the
    database settings and session factory are read only by the semantic branch. A supplied
    embedding client is the serving process's one client and is not closed here. Otherwise the
    command creates and closes its own. A supplied embedding configuration identity answers the
    query cache key. Otherwise it is hashed from the supplied settings. Supplied search, embedding
    and database settings are used as given, and each one the caller omits is loaded after the
    input validation. The required projection answers the lexical methods and the represented
    pairing from the caller's prebuilt dataset projection. A supplied session factory carries the
    serving engine and is never disposed here. Otherwise the command opens one engine lifetime
    from those settings.
    """
    validate_search_inputs(
        query,
        display_language,
        semantic_min_score=semantic_min_score,
        fuzzy_min_score=fuzzy_min_score,
    )
    search_settings = search_settings or load_search_settings()
    course_lookup = CourseLookupService(search_settings, projection=projection)
    with ExitStack() as stack:
        semantic_search: CourseSearchService | None = None
        if include_semantic:
            resolved_settings = (
                database_settings if database_settings is not None else load_database_settings()
            )
            factory = stack.enter_context(
                _database_context(resolved_settings, factory=session_factory)
            )
            embedding_settings = embedding_settings or load_embedding_runtime_settings()
            if hub is None:
                raise ValueError("semantic search requires the serving artifact hub")
            if search_group_count is None:
                raise ValueError("semantic search requires the serving artifact group count")
            if search_active_group_scope is None:
                raise ValueError("semantic search requires the serving artifact active group scope")
            repository = SemanticSearchRepository(
                factory,
                group_count=search_group_count,
                active_group_scope=search_active_group_scope,
            )
            provider = enter_query_embedding_provider(
                stack,
                embedding_settings=embedding_settings,
                search_settings=search_settings,
                client=embedding_client,
                query_cache=query_embedding_cache,
                configuration_hash=embedding_configuration_hash,
            )
            semantic_search = CourseSearchService(repository, provider, hub, search_settings)
        unified_search = UnifiedCourseSearchService(semantic_search, course_lookup, search_settings)
        return unified_search.search(
            query,
            display_language=display_language,
            semantic_min_score=semantic_min_score,
            fuzzy_min_score=fuzzy_min_score,
            include_inactive=include_inactive,
        )
