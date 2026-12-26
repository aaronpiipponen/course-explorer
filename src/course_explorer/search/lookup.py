"""Non-semantic official course lookup: fuzzy displayed name, exact multi-code and substring.

This module owns the separately callable string-matching methods that compose into the unified
single-query entry point. Fuzzy name lookup scores one numpy score array over the projection's
per-language name lists and positions. Exact code lookup reads the projection's normalized code map
and canonical group-to-row map, and substring lookup runs over its scope-aligned NumPy code and
displayed-name arrays with their presence masks. Every method maps only represented courses
through the shared `CourseSummary` and returns every qualifying represented course. Matching uses
the caller-selected `display_language`.

The same normalization, official-name resolution and ordering also drive any caller that narrows
official courses or modules over a supplied projection.

`ModuleLookupService` is the module mode of the same three methods. It matches a module's own code
and displayed name only, over the projection's module index. Exact code lookup reads the index's
code map. Substring lookup compares the index's code and name key arrays, and fuzzy lookup scores
the index's named-row list and positions through the shared course fuzzy scorer and its token
table.

`DisplayLanguage` is caller-owned because the shared summary retains both display names. A requested
display name is used first and the other display name is only a fallback. A hidden second display
name is never matched when a requested name exists. The summary names are projections of the
university map's official display fallback, not exact official language cells. The fuzzy cutoff,
token weight and score tie-break weight are config-owned. Whole-name Jaro-Winkler similarity and
query-token coverage use a 0-100 scale, which must not be blended with the semantic search score
scale.
"""

from __future__ import annotations

import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Literal

import numpy
from pydantic import BaseModel, ConfigDict
from rapidfuzz import process
from rapidfuzz.distance import JaroWinkler

from course_explorer.config import SearchSettings
from course_explorer.curriculum import (
    CourseSummary,
    ModuleSummary,
    RepresentedCourseSummary,
)
from course_explorer.search import native_lookup
from course_explorer.search.projection import (
    CourseLookupRow,
    LookupProjection,
    ModuleLookupRow,
    normalized_text,
    official_name,
)
from course_explorer.search.tokens import LookupTokenTable, title_tokens

DisplayLanguage = Literal["fi", "en"]


class FuzzyCourseResult(BaseModel):
    """One shared official course summary with its RapidFuzz displayed-name similarity score."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    course: CourseSummary
    score: float


def official_display_name(
    summary: CourseSummary | ModuleSummary,
    display_language: DisplayLanguage,
) -> str | None:
    """Resolve one displayed summary name with the other display name as its own fallback."""
    return official_name(summary.name_fi, summary.name_en, display_language)


def _ordered_name_code_key(
    display_name: str | None, name_key: str | None, code_key: str, group_id: str
) -> tuple[bool, str, str, str]:
    """Order a course or module by displayed official name then code without fabricating either."""
    return (display_name is None, name_key or "", code_key, group_id)


def name_code_key(
    summary: CourseSummary | ModuleSummary, display_name: str | None
) -> tuple[bool, str, str, str]:
    """Order a course or module by displayed official name then code without fabricating either."""
    return _ordered_name_code_key(
        display_name,
        None if display_name is None else normalized_text(display_name),
        normalized_text(summary.code if summary.code is not None else ""),
        summary.group_id,
    )


def _row_name_code_key(
    row: CourseLookupRow, display_language: DisplayLanguage
) -> tuple[bool, str, str, str]:
    """Order one row by its normalized displayed official name, code and canonical group."""
    display_name_key = official_name(row.name_fi_key, row.name_en_key, display_language)
    return _ordered_name_code_key(
        display_name_key, display_name_key, row.code_key, row.summary.group_id
    )


def _alphabetical_key(
    row: CourseLookupRow, display_language: DisplayLanguage
) -> tuple[bool, bool, str, str, str]:
    """Order active named courses by displayed official name without fabricating a name."""
    return (not row.summary.is_active, *_row_name_code_key(row, display_language))


def _query_code_tokens(query: str) -> set[str]:
    """Split a query on commas and whitespace into its normalized, nonblank code tokens."""
    return {
        normalized
        for token in re.split(r"[,\s]+", query.strip())
        if (normalized := normalized_text(token))
    }


def _fuzzy_name_scores(
    query: str,
    names: Sequence[str],
    positions: numpy.ndarray,
    table: LookupTokenTable,
    *,
    threshold: float,
    token_weight: float,
    tie_break_weight: float,
) -> numpy.ndarray:
    """Score normalized titles by whole-name similarity and weighted query-token coverage.

    Whole-name similarity is Jaro-Winkler, which is symmetric and rewards a shared prefix. A partial
    whole-string ratio rises with the query length against a short title, so Jaro-Winkler supplies
    this signal and token coverage supplies the per-word typo tolerance. The stronger signal decides
    whether a title reaches the cutoff, and the weaker one adds a bounded share of the remaining
    distance to 100, so it orders matches without pushing one below the cutoff.
    """
    coverage = numpy.zeros(len(names), dtype=numpy.float64)
    query_tokens = title_tokens(query)
    if query_tokens and threshold <= 100 * token_weight:
        native_lookup.apply_token_coverage(
            coverage,
            positions,
            table,
            query_tokens,
            threshold=threshold,
            token_weight=token_weight,
        )
    similarity = (
        process.cdist(
            [query], names, scorer=JaroWinkler.normalized_similarity, dtype=numpy.float64
        )[0]
        * 100.0
    )
    stronger = numpy.maximum(coverage, similarity)
    weaker = numpy.minimum(coverage, similarity)
    scores = stronger + tie_break_weight * weaker * (100.0 - stronger) / 100.0
    scores[stronger < threshold] = 0.0
    return scores


class CourseLookupService:
    """Fuzzy, exact multi-code, and substring lookup over one supplied lookup projection."""

    def __init__(
        self,
        search_settings: SearchSettings,
        *,
        projection: LookupProjection,
    ) -> None:
        self._search_settings = search_settings
        self._projection = projection

    def represented_index(
        self, *, include_inactive: bool
    ) -> Mapping[str, RepresentedCourseSummary]:
        """Return the represented records of one activity scope keyed by canonical group.

        The projection's own identity map answers directly, so a semantic pairing reuses it instead
        of rebuilding a catalogue-sized map per query.
        """
        return (
            self._projection.by_group_id
            if include_inactive
            else self._projection.active_by_group_id
        )

    def academic_year_starts(self, group_id: str) -> tuple[int, ...]:
        """Return one canonical course's sorted distinct curriculum-period years, or ``()``."""
        return self._projection.course_academic_years.get(group_id, ())

    def fuzzy_name_search(
        self,
        query: str,
        *,
        display_language: DisplayLanguage,
        min_score: float | None = None,
        include_inactive: bool = True,
    ) -> tuple[FuzzyCourseResult, ...]:
        """Return every represented course whose displayed official name is similar enough.

        The lookup builds one numpy score array over the projection's searched name list, its
        positions and its token table, and `include_inactive` selects the full or the active list.
        A row without a displayed name is not scored.
        """
        threshold = self._search_settings.fuzzy_search_min_score if min_score is None else min_score
        normalized_query = normalized_text(query)
        if include_inactive:
            names = self._projection.name_keys[display_language]
            positions = self._projection.name_positions[display_language]
        else:
            names = self._projection.active_name_keys[display_language]
            positions = self._projection.active_name_positions[display_language]
        table = self._projection.token_tables[display_language]
        rows_by_position: Sequence[CourseLookupRow] = self._projection.courses
        scores = _fuzzy_name_scores(
            normalized_query,
            names,
            positions,
            table,
            threshold=threshold,
            token_weight=self._search_settings.fuzzy_token_match_weight,
            tie_break_weight=self._search_settings.fuzzy_score_tie_break_weight,
        )
        scored = [
            (rows_by_position[int(positions[index])], float(scores[index]))
            for index in numpy.flatnonzero(scores >= threshold)
        ]

        scored.sort(
            key=lambda item: (
                not item[0].summary.is_active,
                -item[1],
                _row_name_code_key(item[0], display_language),
            )
        )
        return tuple(FuzzyCourseResult(course=row.summary, score=score) for row, score in scored)

    def exact_code_search(
        self,
        query: str,
        *,
        display_language: DisplayLanguage,
        include_inactive: bool = True,
    ) -> tuple[CourseSummary, ...]:
        """Return represented courses whose official code exactly matches one input token (OR)."""
        tokens = _query_code_tokens(query)
        group_ids = {
            group_id for token in tokens for group_id in self._projection.by_code.get(token, ())
        }
        rows = [
            self._projection.course_rows_by_group_id[group_id]
            for group_id in group_ids
            if include_inactive
            or self._projection.course_rows_by_group_id[group_id].summary.is_active
        ]
        rows.sort(key=lambda row: _alphabetical_key(row, display_language))
        return tuple(row.summary for row in rows)

    def substring_search(
        self,
        query: str,
        *,
        display_language: DisplayLanguage,
        include_inactive: bool = True,
    ) -> tuple[CourseSummary, ...]:
        """Return represented courses whose displayed name or official code contains the query."""
        normalized_query = normalized_text(query)
        if include_inactive:
            scoped = self._projection.courses
            codes = self._projection.code_keys
            names = self._projection.substring_name_keys[display_language]
            present = self._projection.substring_name_present[display_language]
        else:
            scoped = self._projection.active_courses
            codes = self._projection.active_code_keys
            names = self._projection.active_substring_name_keys[display_language]
            present = self._projection.active_substring_name_present[display_language]
        matches = (numpy.strings.find(codes, normalized_query) >= 0) | (
            present & (numpy.strings.find(names, normalized_query) >= 0)
        )
        rows = [scoped[int(position)] for position in numpy.flatnonzero(matches)]
        rows.sort(key=lambda row: _alphabetical_key(row, display_language))
        return tuple(row.summary for row in rows)


@dataclass(frozen=True)
class FuzzyModuleResult:
    """One module row with its displayed-name similarity score."""

    row: ModuleLookupRow
    score: float


class ModuleLookupService:
    """Exact code, substring and fuzzy name lookup over one projection's module index.

    Each method returns every module row that matches, ordered by the index's name, code, group
    and version ranking for the display language (fuzzy results by descending score first).
    """

    def __init__(self, search_settings: SearchSettings, *, projection: LookupProjection) -> None:
        self._search_settings = search_settings
        self._index = projection.module_index

    def _ordered(
        self, positions: numpy.ndarray, display_language: DisplayLanguage
    ) -> tuple[ModuleLookupRow, ...]:
        """Return the rows at the positions in the display language's ranking."""
        ranked = positions[numpy.argsort(self._index.order[display_language][positions])]
        return tuple(self._index.rows[int(position)] for position in ranked)

    def exact_code_search(
        self, query: str, *, display_language: DisplayLanguage
    ) -> tuple[ModuleLookupRow, ...]:
        """Return module rows whose code exactly matches one input token (OR)."""
        tokens = _query_code_tokens(query)
        positions = sorted(
            {position for token in tokens for position in self._index.rows_by_code.get(token, ())}
        )
        return self._ordered(numpy.asarray(positions, dtype=numpy.intp), display_language)

    def substring_search(
        self, query: str, *, display_language: DisplayLanguage
    ) -> tuple[ModuleLookupRow, ...]:
        """Return module rows whose displayed name or code contains the query."""
        normalized_query = normalized_text(query)
        matches = (numpy.strings.find(self._index.code_keys, normalized_query) >= 0) | (
            numpy.strings.find(self._index.name_keys[display_language], normalized_query) >= 0
        )
        return self._ordered(numpy.flatnonzero(matches), display_language)

    def fuzzy_name_search(
        self,
        query: str,
        *,
        display_language: DisplayLanguage,
        min_score: float | None = None,
    ) -> tuple[FuzzyModuleResult, ...]:
        """Return every module row whose displayed name is similar enough, best score first."""
        threshold = self._search_settings.fuzzy_search_min_score if min_score is None else min_score
        positions = self._index.fuzzy_positions[display_language]
        scores = _fuzzy_name_scores(
            normalized_text(query),
            self._index.fuzzy_names[display_language],
            positions,
            self._index.token_tables[display_language],
            threshold=threshold,
            token_weight=self._search_settings.fuzzy_token_match_weight,
            tie_break_weight=self._search_settings.fuzzy_score_tie_break_weight,
        )
        kept = numpy.flatnonzero(scores >= threshold)
        rows = positions[kept]
        kept_scores = scores[kept]
        ranked = numpy.lexsort((self._index.order[display_language][rows], -kept_scores))
        return tuple(
            FuzzyModuleResult(
                row=self._index.rows[int(rows[index])], score=float(kept_scores[index])
            )
            for index in ranked
        )
