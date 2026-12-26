"""Immutable normalized lookup projection over the represented course and module reads.

The projection retains the normalized keys the lexical matchers compare, the identity maps the
id-or-code resolver uses, the scope-aligned NumPy code and displayed-name substring arrays with
their presence masks, the per-language encoded native ordering key records, and the per-language
fuzzy-name token tables, name lists and row positions. The supervisor builds one projection before
it forks the workers, and every worker reads the inherited pages.
"""

from __future__ import annotations

import unicodedata
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field

import numpy

from course_explorer.curriculum import (
    CatalogueModuleLookup,
    CatalogueModuleVersionIdentity,
    CourseSummary,
    CurriculumRead,
    ModuleSummary,
    RepresentedCourseSummary,
    module_version_selection,
    module_version_years,
    module_year_universe,
)
from course_explorer.instance import official_display_names
from course_explorer.search.tokens import LookupTokenTable, build_token_table


def normalized_text(value: str) -> str:
    """Apply NFKC, casefolding, and outer trimming only, without other text rewriting."""
    return unicodedata.normalize("NFKC", value).casefold().strip()


@dataclass(frozen=True)
class CourseLookupRow:
    """One official course summary with the normalized keys the matchers compare."""

    summary: CourseSummary
    code_key: str
    name_fi_key: str | None
    name_en_key: str | None


@dataclass(frozen=True)
class ModuleLookupRow:
    """One module version with the normalized keys the matchers compare.

    A module with no code has the empty string as its code key. ``academic_years`` holds the years
    of the module year universe in which the version is one of its group's candidates.
    ``version_rank`` orders the versions of one group, 0 being the newest: versions rank by the
    newest year they hold, then by the greater ``source_version_id``, and a version that holds no
    year ranks after every dated version of its group. ``any_year_rank`` orders the versions of
    one group under **Any**: the versions ``module_version_selection`` returns at the build year
    come first, ordered by ``version_rank``, and the remaining versions follow by
    ``version_rank``. ``in_build_year`` says the build year is one of the version's years.
    """

    summary: ModuleSummary
    code_key: str
    name_fi_key: str | None
    name_en_key: str | None
    academic_years: tuple[int, ...]
    version_rank: int
    any_year_rank: int
    in_build_year: bool


@dataclass(frozen=True)
class ModuleLookupIndex:
    """The module mode of the lookup projection: module version rows with their match columns.

    Every version of every module has one row. ``rows_by_version`` and ``rows_by_code`` map to row
    positions. ``code_keys`` holds one normalized code per row. Per display language, ``name_keys``
    holds the displayed normalized name of every row (empty when the row has none), ``fuzzy_names``
    and ``fuzzy_positions`` hold the named rows only, ``token_tables`` is aligned with ``rows`` and
    ``order`` is every row's rank under the name, code, group and version ordering, with nameless
    rows last.
    """

    rows: tuple[ModuleLookupRow, ...]
    rows_by_version: dict[str, int]
    rows_by_code: dict[str, tuple[int, ...]]
    code_keys: numpy.ndarray
    name_keys: dict[str, numpy.ndarray]
    fuzzy_names: dict[str, tuple[str, ...]]
    fuzzy_positions: dict[str, numpy.ndarray]
    token_tables: dict[str, LookupTokenTable]
    order: dict[str, numpy.ndarray]

    @classmethod
    def build(cls, rows: Sequence[ModuleLookupRow]) -> ModuleLookupIndex:
        """Index the supplied rows in their given order."""
        by_version: dict[str, int] = {}
        by_code: dict[str, list[int]] = {}
        for position, row in enumerate(rows):
            by_version[row.summary.source_version_id] = position
            if row.code_key:
                by_code.setdefault(row.code_key, []).append(position)
        name_keys: dict[str, numpy.ndarray] = {}
        fuzzy_names: dict[str, tuple[str, ...]] = {}
        fuzzy_positions: dict[str, numpy.ndarray] = {}
        token_tables: dict[str, LookupTokenTable] = {}
        order: dict[str, numpy.ndarray] = {}
        for language in ("fi", "en"):
            displayed = [official_name(row.name_fi_key, row.name_en_key, language) for row in rows]
            names, positions = _named_rows(displayed)
            name_keys[language] = numpy.asarray(
                ["" if key is None else key for key in displayed], dtype=numpy.str_
            )
            fuzzy_names[language] = names
            fuzzy_positions[language] = positions
            token_tables[language] = build_token_table(displayed)
            ranked = sorted(
                range(len(rows)),
                key=lambda position: (
                    displayed[position] is None,
                    displayed[position] or "",
                    rows[position].code_key,
                    rows[position].summary.group_id,
                    rows[position].summary.source_version_id,
                ),
            )
            ranks = numpy.empty(len(rows), dtype=numpy.int32)
            ranks[numpy.asarray(ranked, dtype=numpy.int32)] = numpy.arange(
                len(rows), dtype=numpy.int32
            )
            order[language] = ranks
        return cls(
            rows=tuple(rows),
            rows_by_version=by_version,
            rows_by_code={code: tuple(found) for code, found in by_code.items()},
            code_keys=numpy.asarray([row.code_key for row in rows], dtype=numpy.str_),
            name_keys=name_keys,
            fuzzy_names=fuzzy_names,
            fuzzy_positions=fuzzy_positions,
            token_tables=token_tables,
            order=order,
        )


@dataclass(frozen=True)
class LookupProjection:
    """One dataset's normalized course rows, module identities, identity maps and name lists.

    ``by_group_id`` holds every represented record by canonical group, and ``active_by_group_id``
    the active-only subset, so the id-or-code resolver and the semantic pairing answer without a
    database read or a rebuild. A code shared by more than one group is ambiguous.
    ``name_keys`` and ``name_positions`` hold each display language's normalized displayed-name list
    and the row position of every name, and the ``active_`` pair holds the active-only lists.
    ``token_tables`` holds one fuzzy-name token table per display language, aligned with ``courses``.
    ``course_academic_years`` maps each canonical course to its sorted distinct curriculum-period
    years. A course with no membership has no entry. The module rows and their years live in
    ``module_index``.

    ``course_rows_by_group_id`` maps each canonical course group to its lookup row. ``code_keys``,
    ``active_code_keys`` and the per-language ``substring_name_keys`` arrays with their
    ``substring_name_present`` masks hold the precomputed substring search inputs of each scope.
    ``encoded_name_keys`` maps each display language and canonical group to the native ordering key
    record of that course.
    """

    courses: tuple[CourseLookupRow, ...]
    active_courses: tuple[CourseLookupRow, ...]
    modules: tuple[CatalogueModuleLookup, ...]
    by_group_id: dict[str, RepresentedCourseSummary] = field(default_factory=dict)
    active_by_group_id: dict[str, RepresentedCourseSummary] = field(default_factory=dict)
    by_code: dict[str, tuple[str, ...]] = field(default_factory=dict)
    token_tables: dict[str, LookupTokenTable] = field(default_factory=dict)
    name_keys: dict[str, tuple[str, ...]] = field(default_factory=dict)
    name_positions: dict[str, numpy.ndarray] = field(default_factory=dict)
    active_name_keys: dict[str, tuple[str, ...]] = field(default_factory=dict)
    active_name_positions: dict[str, numpy.ndarray] = field(default_factory=dict)
    module_index: ModuleLookupIndex = field(default_factory=lambda: ModuleLookupIndex.build(()))
    course_academic_years: dict[str, tuple[int, ...]] = field(default_factory=dict)
    course_rows_by_group_id: dict[str, CourseLookupRow] = field(default_factory=dict)
    code_keys: numpy.ndarray = field(default_factory=lambda: numpy.asarray([], dtype=numpy.str_))
    active_code_keys: numpy.ndarray = field(
        default_factory=lambda: numpy.asarray([], dtype=numpy.str_)
    )
    substring_name_keys: dict[str, numpy.ndarray] = field(default_factory=dict)
    substring_name_present: dict[str, numpy.ndarray] = field(default_factory=dict)
    active_substring_name_keys: dict[str, numpy.ndarray] = field(default_factory=dict)
    active_substring_name_present: dict[str, numpy.ndarray] = field(default_factory=dict)
    encoded_name_keys: dict[str, dict[str, bytes]] = field(default_factory=dict)


def build_lookup_rows(records: Sequence[CourseSummary]) -> tuple[CourseLookupRow, ...]:
    """Build one normalized row per supplied summary, without reading anything."""
    return tuple(
        CourseLookupRow(
            summary=record,
            code_key=normalized_text(record.code),
            name_fi_key=None if record.name_fi is None else normalized_text(record.name_fi),
            name_en_key=None if record.name_en is None else normalized_text(record.name_en),
        )
        for record in records
    )


def official_name(name_fi: str | None, name_en: str | None, display_language: str) -> str | None:
    """Return the requested display name, or the other display name when it is absent.

    The two values are already the university map's display projections for the interface
    languages, not exact official language cells.
    """
    requested = name_fi if display_language == "fi" else name_en
    if requested is not None:
        return requested
    return name_en if display_language == "fi" else name_fi


def encoded_name_key(record: RepresentedCourseSummary, display_language: str) -> bytes:
    """Return the native ordering key record of one represented course at one display language.

    The record is the missing-name byte, the three little-endian 32-bit lengths of the UTF-8 bytes
    of the normalized displayed name, the normalized code and the canonical group id, then those
    three byte strings in that order.
    """
    displayed = official_name(record.summary.name_fi, record.summary.name_en, display_language)
    name_bytes = b"" if displayed is None else normalized_text(displayed).encode("utf-8")
    code_bytes = normalized_text(record.summary.code or "").encode("utf-8")
    group_bytes = record.summary.group_id.encode("utf-8")
    header = (
        bytes([1 if displayed is None else 0])
        + len(name_bytes).to_bytes(4, "little")
        + len(code_bytes).to_bytes(4, "little")
        + len(group_bytes).to_bytes(4, "little")
    )
    return header + name_bytes + code_bytes + group_bytes


def _named_rows(displayed: Sequence[str | None]) -> tuple[tuple[str, ...], numpy.ndarray]:
    """Return the displayed names that exist and the row position of each."""
    named = tuple((position, key) for position, key in enumerate(displayed) if key is not None)
    return (
        tuple(key for _position, key in named),
        numpy.asarray([position for position, _key in named], dtype=numpy.int32),
    )


def _version_ranks(
    versions: Sequence[CatalogueModuleVersionIdentity],
    years_by_version: Mapping[str, tuple[int, ...]],
) -> dict[str, int]:
    """Return each version's rank within its group: 0 is the newest.

    Versions rank by the newest year they hold, then by the greater ``source_version_id``. A version
    that holds no year follows every dated version.
    """
    ordered = sorted(versions, key=lambda version: version.source_version_id, reverse=True)
    ordered = sorted(
        ordered,
        key=lambda version: (
            0 if years_by_version[version.source_version_id] else 1,
            -max(years_by_version[version.source_version_id], default=0),
        ),
    )
    return {version.source_version_id: rank for rank, version in enumerate(ordered)}


def _build_module_rows(
    modules: Sequence[CatalogueModuleLookup],
    *,
    academic_year_start: int,
    display_fallback: Mapping[str, Sequence[str]],
) -> tuple[ModuleLookupRow, ...]:
    """Return one row per version of every module, with the version's own years and rank."""
    universe = module_year_universe(modules, academic_year_start=academic_year_start)
    rows = []
    for module in modules:
        years_by_version = module_version_years(module.versions, academic_years=universe)
        ranks = _version_ranks(module.versions, years_by_version)
        policy_ids = {
            version.source_version_id
            for version in module_version_selection(
                module.versions, academic_year_start=academic_year_start
            )
        }
        ordered_versions = sorted(
            module.versions,
            key=lambda version: (
                version.source_version_id not in policy_ids,
                ranks[version.source_version_id],
            ),
        )
        any_year_ranks = {
            version.source_version_id: rank for rank, version in enumerate(ordered_versions)
        }
        for version in module.versions:
            displayed = official_display_names(version.names, display_fallback=display_fallback)
            name_fi, name_en = displayed["fi"], displayed["en"]
            years = years_by_version[version.source_version_id]
            rows.append(
                ModuleLookupRow(
                    summary=ModuleSummary(
                        group_id=module.group_id,
                        source_version_id=version.source_version_id,
                        module_type=version.module_type,
                        code=version.code,
                        name_fi=name_fi,
                        name_en=name_en,
                        credits_min=version.target_credits_min,
                        credits_max=version.target_credits_max,
                    ),
                    code_key=normalized_text(version.code or ""),
                    name_fi_key=None if name_fi is None else normalized_text(name_fi),
                    name_en_key=None if name_en is None else normalized_text(name_en),
                    academic_years=years,
                    version_rank=ranks[version.source_version_id],
                    any_year_rank=any_year_ranks[version.source_version_id],
                    in_build_year=academic_year_start in years,
                )
            )
    return tuple(rows)


def build_lookup_projection(
    curriculum: CurriculumRead,
    *,
    academic_year_start: int,
    display_fallback: Mapping[str, Sequence[str]],
) -> LookupProjection:
    """Read the represented summaries and the module projection once and index their identities.

    The module rows are every module version with its years, with their names resolved through
    ``display_fallback``. The course year map is the course memberships the read seam returns.
    """
    represented = curriculum.list_represented_summaries(active_only=None)
    courses = build_lookup_rows(tuple(record.summary for record in represented))
    active_courses = tuple(row for row in courses if row.summary.is_active)
    modules = curriculum.list_module_lookup()
    groups_by_code: dict[str, list[str]] = {}
    for row in courses:
        groups_by_code.setdefault(row.code_key, []).append(row.summary.group_id)
    name_keys: dict[str, tuple[str, ...]] = {}
    name_positions: dict[str, numpy.ndarray] = {}
    active_name_keys: dict[str, tuple[str, ...]] = {}
    active_name_positions: dict[str, numpy.ndarray] = {}
    substring_name_keys: dict[str, numpy.ndarray] = {}
    substring_name_present: dict[str, numpy.ndarray] = {}
    active_substring_name_keys: dict[str, numpy.ndarray] = {}
    active_substring_name_present: dict[str, numpy.ndarray] = {}
    for language in ("fi", "en"):
        names, positions = _named_rows(
            [official_name(row.name_fi_key, row.name_en_key, language) for row in courses]
        )
        name_keys[language] = names
        name_positions[language] = positions
        is_active = [courses[int(position)].summary.is_active for position in positions]
        active_name_keys[language] = tuple(
            key for key, active in zip(names, is_active, strict=True) if active
        )
        active_name_positions[language] = positions[numpy.asarray(is_active, dtype=bool)]
        displayed = [official_name(row.name_fi_key, row.name_en_key, language) for row in courses]
        substring_name_keys[language] = numpy.asarray(
            ["" if key is None else key for key in displayed], dtype=numpy.str_
        )
        substring_name_present[language] = numpy.asarray(
            [key is not None for key in displayed], dtype=bool
        )
        active_displayed = [
            official_name(row.name_fi_key, row.name_en_key, language) for row in active_courses
        ]
        active_substring_name_keys[language] = numpy.asarray(
            ["" if key is None else key for key in active_displayed], dtype=numpy.str_
        )
        active_substring_name_present[language] = numpy.asarray(
            [key is not None for key in active_displayed], dtype=bool
        )
    return LookupProjection(
        courses=courses,
        active_courses=active_courses,
        modules=modules,
        by_group_id={record.summary.group_id: record for record in represented},
        active_by_group_id={
            record.summary.group_id: record for record in represented if record.summary.is_active
        },
        by_code={code: tuple(groups) for code, groups in groups_by_code.items()},
        token_tables={
            language: build_token_table(
                tuple(official_name(row.name_fi_key, row.name_en_key, language) for row in courses)
            )
            for language in ("fi", "en")
        },
        name_keys=name_keys,
        name_positions=name_positions,
        active_name_keys=active_name_keys,
        active_name_positions=active_name_positions,
        module_index=ModuleLookupIndex.build(
            _build_module_rows(
                modules,
                academic_year_start=academic_year_start,
                display_fallback=display_fallback,
            )
        ),
        course_academic_years=curriculum.list_course_academic_years(),
        course_rows_by_group_id={row.summary.group_id: row for row in courses},
        code_keys=numpy.asarray([row.code_key for row in courses], dtype=numpy.str_),
        active_code_keys=numpy.asarray([row.code_key for row in active_courses], dtype=numpy.str_),
        substring_name_keys=substring_name_keys,
        substring_name_present=substring_name_present,
        active_substring_name_keys=active_substring_name_keys,
        active_substring_name_present=active_substring_name_present,
        encoded_name_keys={
            language: {
                record.summary.group_id: encoded_name_key(record, language)
                for record in represented
            }
            for language in ("fi", "en")
        },
    )
