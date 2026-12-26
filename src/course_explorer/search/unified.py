"""Unified single-query search composition over the match services.

This module owns the one product-facing ``UnifiedCourseSearchService`` plus its result and report
contracts. It attempts the separately callable exact-code, substring and fuzzy-name services exactly
once for every valid query, takes the represented course records from the lookup service when a
semantic service needs their identity pairing, attempts the semantic service the same way when one
is supplied, merges their results to one entry per canonical ``course.group_id``, retains every
match source, keeps the fuzzy (`0-100`) and semantic (`[-1, 1]`) score scales in distinct fields, and
orders merged courses by the config-owned ``SearchSettings.search_tier_priority`` then
active-before-inactive then the primary method's own result position.

An embedding request failure against the embedding service is the one failure that leaves a usable
report: the query then contributes no semantic match and the report states that semantic matching
was unavailable. Every other failure propagates. A site that serves no semantic matching supplies
``None``, so the query runs the lexical methods alone and the report omits the semantic tier.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from collections.abc import Set as AbstractSet

from pydantic import BaseModel, ConfigDict

from course_explorer.config import SearchMethod, SearchSettings
from course_explorer.curriculum import (
    CourseSummary,
    RepresentedCourseSummary,
)
from course_explorer.embeddings.provider import EmbeddingRequestError
from course_explorer.search.lookup import (
    CourseLookupService,
    DisplayLanguage,
    FuzzyCourseResult,
)
from course_explorer.search.service import CourseSearchResult, CourseSearchService


def effective_tiers(
    configured: Sequence[SearchMethod], *, semantic_served: bool
) -> tuple[SearchMethod, ...]:
    """Return the configured tier order, without ``semantic`` when no semantic service answers."""
    return tuple(method for method in configured if semantic_served or method != "semantic")


def order_by_tier(
    priority: Sequence[SearchMethod],
    sources: Mapping[str, Mapping[SearchMethod, int]],
    inactive: AbstractSet[str],
) -> tuple[tuple[str, tuple[SearchMethod, ...]], ...]:
    """Return each group id with its match sources in tier order, groups in result order.

    ``sources`` maps a group id to the position of its match in each method's own result list.
    Groups sort by the tier position of their primary source, then active before inactive, then the
    primary source's own position.
    """
    tier_position = {method: index for index, method in enumerate(priority)}
    ordered = {
        group_id: tuple(sorted(group_sources, key=tier_position.__getitem__))
        for group_id, group_sources in sources.items()
    }
    keyed = sorted(
        ordered,
        key=lambda group_id: (
            tier_position[ordered[group_id][0]],
            group_id in inactive,
            sources[group_id][ordered[group_id][0]],
        ),
    )
    return tuple((group_id, ordered[group_id]) for group_id in keyed)


class _UnifiedModel(BaseModel):
    """Frozen, closed DTO base for the unified-search contract."""

    model_config = ConfigDict(extra="forbid", frozen=True)


class UnifiedCourseSearchResult(_UnifiedModel):
    """One canonical course with every match source, the per-method scores and its academic years."""

    course: CourseSummary
    match_sources: tuple[SearchMethod, ...]
    fuzzy_score: float | None = None
    semantic_score: float | None = None
    academic_year_starts: tuple[int, ...]


class UnifiedSearchReport(_UnifiedModel):
    """One unified query's effective policy, semantic availability, and merged tier-ordered results."""

    display_language: DisplayLanguage
    semantic_min_score: float
    fuzzy_min_score: float
    include_inactive: bool
    semantic_available: bool
    tier_priority: tuple[SearchMethod, ...]
    results: tuple[UnifiedCourseSearchResult, ...]


class UnifiedCourseSearchService:
    """Run every match method once and report merged results under config-owned tiering."""

    def __init__(
        self,
        semantic_search: CourseSearchService | None,
        course_lookup: CourseLookupService,
        search_settings: SearchSettings,
    ) -> None:
        self._semantic_search = semantic_search
        self._course_lookup = course_lookup
        self._search_settings = search_settings

    def search(
        self,
        query: str,
        *,
        display_language: DisplayLanguage,
        semantic_min_score: float | None = None,
        fuzzy_min_score: float | None = None,
        include_inactive: bool = True,
    ) -> UnifiedSearchReport:
        """Dispatch the configured methods, merge by canonical group, and report the outcome.

        The query contributes semantic matches only when its embedding request succeeds, so an
        ``EmbeddingRequestError`` from the semantic service leaves ``semantic_available`` false and
        every other failure propagates. ``semantic_available`` is true for a successful request that
        matched no course. Without a semantic service the query is served by the three lexical
        methods alone, semantic matching is unavailable, and the effective tier order omits
        ``semantic``.
        """
        represented: Mapping[str, RepresentedCourseSummary] | None = None
        if self._semantic_search is not None:
            represented = self._course_lookup.represented_index(include_inactive=include_inactive)
        exact_matches = self._course_lookup.exact_code_search(
            query,
            display_language=display_language,
            include_inactive=include_inactive,
        )
        substring_matches = self._course_lookup.substring_search(
            query,
            display_language=display_language,
            include_inactive=include_inactive,
        )
        fuzzy_matches = self._course_lookup.fuzzy_name_search(
            query,
            display_language=display_language,
            min_score=fuzzy_min_score,
            include_inactive=include_inactive,
        )
        semantic_matches: tuple[CourseSearchResult, ...] = ()
        semantic_available = False
        if self._semantic_search is not None:
            try:
                semantic_matches = self._semantic_search.search_courses(
                    query,
                    min_score=semantic_min_score,
                    include_inactive=include_inactive,
                    represented=represented,
                )
            except EmbeddingRequestError:
                semantic_matches = ()
                semantic_available = False
            else:
                semantic_available = True

        configured_tiers = self._search_settings.search_tier_priority
        tiers = effective_tiers(configured_tiers, semantic_served=self._semantic_search is not None)
        effective_semantic_min_score = (
            self._search_settings.semantic_search_min_score
            if semantic_min_score is None
            else semantic_min_score
        )
        effective_fuzzy_min_score = (
            self._search_settings.fuzzy_search_min_score
            if fuzzy_min_score is None
            else fuzzy_min_score
        )
        return UnifiedSearchReport(
            display_language=display_language,
            semantic_min_score=effective_semantic_min_score,
            fuzzy_min_score=effective_fuzzy_min_score,
            include_inactive=include_inactive,
            semantic_available=semantic_available,
            tier_priority=tiers,
            results=self._merge(exact_matches, substring_matches, fuzzy_matches, semantic_matches),
        )

    def _merge(
        self,
        exact_matches: tuple[CourseSummary, ...],
        substring_matches: tuple[CourseSummary, ...],
        fuzzy_matches: tuple[FuzzyCourseResult, ...],
        semantic_matches: tuple[CourseSearchResult, ...],
    ) -> tuple[UnifiedCourseSearchResult, ...]:
        """Deduplicate per canonical group while keeping every ordered source and score."""
        priority = self._search_settings.search_tier_priority
        summaries: dict[str, CourseSummary] = {}
        sources: dict[str, dict[SearchMethod, int]] = {}
        fuzzy_scores: dict[str, float] = {}
        semantic_scores: dict[str, float] = {}

        def register(
            group_id: str, summary: CourseSummary, method: SearchMethod, position: int
        ) -> None:
            summaries.setdefault(group_id, summary)
            sources.setdefault(group_id, {})[method] = position

        for position, summary in enumerate(exact_matches):
            register(summary.group_id, summary, "exact_code", position)
        for position, summary in enumerate(substring_matches):
            register(summary.group_id, summary, "substring", position)
        for position, fuzzy in enumerate(fuzzy_matches):
            register(fuzzy.course.group_id, fuzzy.course, "fuzzy_name", position)
            fuzzy_scores[fuzzy.course.group_id] = fuzzy.score
        for position, semantic in enumerate(semantic_matches):
            register(semantic.course.group_id, semantic.course, "semantic", position)
            semantic_scores[semantic.course.group_id] = semantic.score

        inactive = {group_id for group_id, summary in summaries.items() if not summary.is_active}
        return tuple(
            UnifiedCourseSearchResult(
                course=summaries[group_id],
                match_sources=ordered_sources,
                fuzzy_score=fuzzy_scores.get(group_id),
                semantic_score=semantic_scores.get(group_id),
                academic_year_starts=self._course_lookup.academic_year_starts(group_id),
            )
            for group_id, ordered_sources in order_by_tier(priority, sources, inactive)
        )
