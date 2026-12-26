"""Module search composition: the three lexical methods and the stored-vector comparison.

This module owns the module report contracts, the semantic comparison of one hub-centered query
with the stored module version vectors, and the one service that merges the four methods to one
result per matching module version under the config-owned tier order. A version is matched through
its own code, name and vector only, never through the courses it contains. Every module version has
its own row, and each projected version with a member that has a centroid has its own vector. An
embedding request failure leaves a usable lexical report with semantic matching unavailable, and a
site with no semantic service omits the semantic tier.
"""

from __future__ import annotations

from collections.abc import Collection, Sequence

import numpy
from pydantic import BaseModel, ConfigDict

from course_explorer.config import SearchMethod, SearchSettings
from course_explorer.curriculum import ModuleSummary
from course_explorer.embeddings.provider import EmbeddingProvider, EmbeddingRequestError
from course_explorer.embeddings.vector_math import unit_row
from course_explorer.recommendations import native_scorer
from course_explorer.search.lookup import DisplayLanguage, ModuleLookupService
from course_explorer.search.projection import LookupProjection, ModuleLookupRow
from course_explorer.search.unified import effective_tiers, order_by_tier


class _ModuleSearchModel(BaseModel):
    """Frozen, closed DTO base for the module-search contract."""

    model_config = ConfigDict(extra="forbid", frozen=True)


class ModuleSearchResult(_ModuleSearchModel):
    """One module version with every match source, the per-method scores and its own years.

    ``academic_year_starts`` holds the years in which this version is one of its group's
    candidates, ``version_rank`` orders the versions of its group, 0 being the newest, and
    ``any_year_rank`` gives the row's place under **Any**, as the projection computes it.
    """

    module: ModuleSummary
    match_sources: tuple[SearchMethod, ...]
    fuzzy_score: float | None = None
    semantic_score: float | None = None
    academic_year_starts: tuple[int, ...]
    version_rank: int
    any_year_rank: int


class ModuleSearchReport(_ModuleSearchModel):
    """One module query's effective policy, semantic availability and tier-ordered results."""

    display_language: DisplayLanguage
    semantic_min_score: float
    fuzzy_min_score: float
    semantic_available: bool
    tier_priority: tuple[SearchMethod, ...]
    results: tuple[ModuleSearchResult, ...]


class ModuleSemanticSearch:
    """Compare one hub-centered query with the stored module version vectors."""

    def __init__(
        self,
        provider: EmbeddingProvider,
        hub: Sequence[float],
        module_vectors: numpy.ndarray,
        module_version_ids: numpy.ndarray,
        search_settings: SearchSettings,
    ) -> None:
        self._provider = provider
        self._hub = hub
        self._module_vectors = module_vectors
        self._module_version_ids = module_version_ids
        self._search_settings = search_settings

    def search(
        self, query: str, *, min_score: float | None = None
    ) -> tuple[tuple[str, float], ...]:
        """Return each module version whose vector reaches the threshold, best score first.

        Ties on the score order by module version id.
        """
        threshold = (
            self._search_settings.module_semantic_search_min_score
            if min_score is None
            else min_score
        )
        if len(self._module_version_ids) == 0:
            # An empty dataset opens an empty hub, which no query vector can be centered on.
            return ()
        embedding = numpy.asarray(self._provider.embed((query,))[0], dtype=numpy.float64)
        hub_array = numpy.asarray(self._hub, dtype=numpy.float64)
        query_unit = unit_row(embedding - hub_array)
        rows, scores = native_scorer.compare_vectors(
            self._module_vectors, query_unit, min_score=threshold
        )
        version_ids = self._module_version_ids[rows]
        ranked = numpy.lexsort((version_ids, -scores))
        return tuple((str(version_ids[index]), float(scores[index])) for index in ranked)


class ModuleSearchService:
    """Run every module match method once and report merged results under config-owned tiering."""

    def __init__(
        self,
        semantic_search: ModuleSemanticSearch | None,
        module_lookup: ModuleLookupService,
        projection: LookupProjection,
        search_settings: SearchSettings,
    ) -> None:
        self._semantic_search = semantic_search
        self._module_lookup = module_lookup
        self._projection = projection
        self._search_settings = search_settings

    def search(
        self,
        query: str,
        *,
        display_language: DisplayLanguage,
        semantic_min_score: float | None = None,
        fuzzy_min_score: float | None = None,
        excluded_versions: Collection[str] = (),
    ) -> ModuleSearchReport:
        """Dispatch the configured methods, merge by module version and report the outcome.

        An ``EmbeddingRequestError`` leaves ``semantic_available`` false with the lexical results,
        and every other failure propagates. A stored vector for a version the projection lacks
        raises ``ValueError``. Versions named by ``excluded_versions`` are left out before the
        result rows are built, and the remaining rows keep their method-source positions and order.
        """
        index = self._projection.module_index
        rows: dict[str, ModuleLookupRow] = {}
        sources: dict[str, dict[SearchMethod, int]] = {}
        fuzzy_scores: dict[str, float] = {}
        semantic_scores: dict[str, float] = {}

        def register(
            version_id: str, row: ModuleLookupRow, method: SearchMethod, position: int
        ) -> None:
            rows.setdefault(version_id, row)
            sources.setdefault(version_id, {}).setdefault(method, position)

        lexical = (
            (
                "exact_code",
                self._module_lookup.exact_code_search(query, display_language=display_language),
            ),
            (
                "substring",
                self._module_lookup.substring_search(query, display_language=display_language),
            ),
        )
        for method, found in lexical:
            for position, row in enumerate(found):
                register(row.summary.source_version_id, row, method, position)
        for position, fuzzy in enumerate(
            self._module_lookup.fuzzy_name_search(
                query, display_language=display_language, min_score=fuzzy_min_score
            )
        ):
            version_id = fuzzy.row.summary.source_version_id
            register(version_id, fuzzy.row, "fuzzy_name", position)
            fuzzy_scores.setdefault(version_id, fuzzy.score)

        semantic_available = False
        if self._semantic_search is not None:
            try:
                matches = self._semantic_search.search(query, min_score=semantic_min_score)
            except EmbeddingRequestError:
                matches = ()
            else:
                semantic_available = True
            for position, (version_id, score) in enumerate(matches):
                found = index.rows_by_version.get(version_id)
                if found is None:
                    raise ValueError(
                        f"module vector {version_id} has no module version in the projection"
                    )
                register(version_id, index.rows[found], "semantic", position)
                semantic_scores[version_id] = score

        configured = self._search_settings.search_tier_priority
        tiers = effective_tiers(configured, semantic_served=self._semantic_search is not None)
        return ModuleSearchReport(
            display_language=display_language,
            semantic_min_score=(
                self._search_settings.module_semantic_search_min_score
                if semantic_min_score is None
                else semantic_min_score
            ),
            fuzzy_min_score=(
                self._search_settings.fuzzy_search_min_score
                if fuzzy_min_score is None
                else fuzzy_min_score
            ),
            semantic_available=semantic_available,
            tier_priority=tiers,
            results=tuple(
                ModuleSearchResult(
                    module=rows[version_id].summary,
                    match_sources=ordered_sources,
                    fuzzy_score=fuzzy_scores.get(version_id),
                    semantic_score=semantic_scores.get(version_id),
                    academic_year_starts=rows[version_id].academic_years,
                    version_rank=rows[version_id].version_rank,
                    any_year_rank=rows[version_id].any_year_rank,
                )
                for version_id, ordered_sources in order_by_tier(tiers, sources, frozenset())
                if version_id not in excluded_versions
            ),
        )
