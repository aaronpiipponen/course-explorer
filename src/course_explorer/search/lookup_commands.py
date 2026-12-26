"""Reusable read-only composition for the full official catalogue and transient course summaries.

Bulk summary resolution uses the shared official identity resolver, preserving order and repeats
without exposing representative provenance. The catalogue command reads the official course summary
projection and the projected module identities once, or takes both from a supplied lookup projection,
selects each canonical module's policy versions through `module_version_selection`, and returns only
canonical identity, code, displayed summary names, credits and the activity flag for courses and the
module kind for modules. A module candidate additionally carries the exact version identity, validity
bounds, curriculum-period memberships and whether the policy selects it, because more than one policy
or stored version of one canonical module must stay distinguishable. The report also carries the
fixed filter options the browser narrows by: the build year, the academic years that exist per side,
the credit bounds per side, the credit-slider step, and the module types, credit bounds and years
every stored module version states. Reports are request-local values consumed by CLI and web callers.
Neither command carries teaching text, descriptions, prerequisites, inferred analysis or course
representative source identity.
"""

from __future__ import annotations

from collections.abc import Collection, Sequence
from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session, sessionmaker

from course_explorer.config import (
    DatabaseSettings,
    load_database_settings,
    load_instance_settings,
    load_normalization_settings,
    load_search_settings,
)
from course_explorer.curriculum import (
    CatalogueCurriculumPeriod,
    CatalogueModuleLookup,
    CatalogueModuleVersionIdentity,
    CourseSummary,
    module_period_years,
    module_version_selection,
)
from course_explorer.curriculum_repository import CurriculumRepository
from course_explorer.db.session import database_context as _database_context
from course_explorer.enums import ModuleType
from course_explorer.instance import UniversityMetadata, official_display_names
from course_explorer.search.projection import (
    CourseLookupRow,
    LookupProjection,
    build_lookup_rows,
)
from course_explorer.search.resolver import CourseResolver


class CourseSummariesReport(BaseModel):
    """Transient ordered official summaries resolved for browser-owned course identities."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    results: tuple[CourseSummary, ...]


class NarrowingCourse(BaseModel):
    """One official course identity with only the values a local narrowing filter consumes."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    group_id: str
    code: str
    name_fi: str | None = None
    name_en: str | None = None
    credits_min: Decimal | None
    credits_max: Decimal | None = None
    is_active: bool


class NarrowingModuleVersion(BaseModel):
    """One official module version's exact identity, validity and displayed summary names.

    ``selected_by_policy`` is true when ``module_version_selection`` returns this version at the
    build year.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    source_version_id: str
    module_type: ModuleType
    code: str | None = None
    name_fi: str | None = None
    name_en: str | None = None
    validity_start: date | None = None
    validity_end: date | None = None
    curriculum_periods: tuple[CatalogueCurriculumPeriod, ...]
    selected_by_policy: bool


class NarrowingModule(BaseModel):
    """One canonical module with its policy versions, or every stored version when the catalogue
    asks for all versions, the policy versions first."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    group_id: str
    candidates: tuple[NarrowingModuleVersion, ...]


class CatalogueFilterOptions(BaseModel):
    """The fixed filter options a catalogue build writes for the browser's search filters.

    ``academic_year_start`` is the build year the structure pickers' module candidates were
    selected for. The module academic-year filter defaults to **Any**, and the browser adds the
    build year to its options. ``course_academic_years`` and ``module_academic_years`` are the
    sorted distinct curriculum-period years that exist per side.
    The four credit bounds are the minimum and maximum stored credit value per side, each ``None``
    when no entry on that side states one. The module side covers every module version, not the
    build-year candidates alone. ``credit_filter_step`` is the configured granularity of the Credits
    slider. ``module_types`` holds every module type a stored module version carries, in the enum's
    declared order.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    academic_year_start: int
    course_academic_years: tuple[int, ...]
    module_academic_years: tuple[int, ...]
    course_credits_min: Decimal | None
    course_credits_max: Decimal | None
    module_credits_min: Decimal | None
    module_credits_max: Decimal | None
    credit_filter_step: Decimal
    module_types: tuple[ModuleType, ...]


class CatalogueReport(BaseModel):
    """The full official catalogue every browser narrowing surface filters locally."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    courses: tuple[NarrowingCourse, ...]
    modules: tuple[NarrowingModule, ...]
    filter_options: CatalogueFilterOptions


def run_course_summaries_command(
    identifiers: Collection[str],
    *,
    database_settings: DatabaseSettings | None = None,
    projection: LookupProjection | None = None,
    session_factory: sessionmaker[Session] | None = None,
    university: UniversityMetadata | None = None,
) -> CourseSummariesReport:
    """Resolve canonical IDs/exact codes through the shared resolver into official summaries.

    A supplied projection answers the resolution without a database read. A supplied session factory
    carries the serving engine and is never disposed here. The supplied university policy, or the
    configured one, supplies the summary display policy.
    """
    materialized = tuple(identifiers)
    if not materialized:
        return CourseSummariesReport(results=())
    resolved_university = load_instance_settings().university if university is None else university
    resolved_settings = (
        database_settings if database_settings is not None else load_database_settings()
    )
    with _database_context(resolved_settings, factory=session_factory) as factory:
        resolver = CourseResolver(
            CurriculumRepository(factory, university=resolved_university), projection=projection
        )
        resolved = resolver.resolve_courses(materialized)
    return CourseSummariesReport(results=tuple(record.summary for record in resolved))


def run_catalogue_command(
    *,
    database_settings: DatabaseSettings | None = None,
    academic_year_start: int | None = None,
    projection: LookupProjection | None = None,
    session_factory: sessionmaker[Session] | None = None,
    university: UniversityMetadata | None = None,
    all_versions: bool = False,
) -> CatalogueReport:
    """Read the official catalogue at one academic year.

    A supplied projection answers both the course rows and the module identities. Otherwise the
    course summaries and the module lookup are read once from the one repository, and so are the
    course academic years. A supplied academic year is used as given, and otherwise the configured
    one is read here. The supplied university policy, or the configured one, resolves each module
    version's two display names. The report carries the fixed filter options: the course rows
    produce the course side, every stored module version the module side, and the build year and the
    configured credit-slider step. With ``all_versions`` every stored module version is projected,
    with the policy versions first, so the local version picker can offer them all while search
    still displays the policy version. Each candidate says whether the policy selects it. A supplied
    session factory carries the serving engine and is never disposed here.
    """
    academic_year_start = (
        academic_year_start or load_normalization_settings().current_academic_year_start
    )
    search_settings = load_search_settings()
    resolved_university = load_instance_settings().university if university is None else university
    resolved_settings = (
        database_settings if database_settings is not None else load_database_settings()
    )
    with _database_context(resolved_settings, factory=session_factory) as factory:
        repository = CurriculumRepository(factory, university=resolved_university)
        if projection is not None:
            rows = projection.courses
            module_lookup = projection.modules
            course_academic_years = projection.course_academic_years
        else:
            rows = build_lookup_rows(
                tuple(
                    record.summary
                    for record in repository.list_represented_summaries(active_only=None)
                )
            )
            module_lookup = repository.list_module_lookup()
            course_academic_years = repository.list_course_academic_years()
        courses = tuple(
            sorted(
                (
                    NarrowingCourse(
                        group_id=row.summary.group_id,
                        code=row.summary.code,
                        name_fi=row.summary.name_fi,
                        name_en=row.summary.name_en,
                        credits_min=row.summary.credits_min,
                        credits_max=row.summary.credits_max,
                        is_active=row.summary.is_active,
                    )
                    for row in rows
                ),
                key=lambda course: course.group_id,
            )
        )
        modules = []
        for module in module_lookup:
            policy = module_version_selection(
                module.versions, academic_year_start=academic_year_start
            )
            policy_ids = {version.source_version_id for version in policy}
            candidates = policy
            if all_versions:
                candidates = tuple(policy) + tuple(
                    version
                    for version in module.versions
                    if version.source_version_id not in policy_ids
                )
            if not candidates:
                continue
            projected: list[NarrowingModuleVersion] = []
            for version in candidates:
                displayed = official_display_names(
                    version.names,
                    display_fallback=resolved_university.display_fallback,
                )
                projected.append(
                    NarrowingModuleVersion(
                        source_version_id=version.source_version_id,
                        module_type=version.module_type,
                        code=version.code,
                        name_fi=displayed["fi"],
                        name_en=displayed["en"],
                        validity_start=version.validity_start,
                        validity_end=version.validity_end,
                        curriculum_periods=version.curriculum_periods,
                        selected_by_policy=version.source_version_id in policy_ids,
                    )
                )
            modules.append(NarrowingModule(group_id=module.group_id, candidates=tuple(projected)))
    return CatalogueReport(
        courses=courses,
        modules=tuple(sorted(modules, key=lambda module: module.group_id)),
        filter_options=_catalogue_filter_options(
            academic_year_start=academic_year_start,
            credit_filter_step=search_settings.credit_filter_step,
            rows=rows,
            course_academic_years=course_academic_years,
            module_lookup=module_lookup,
            module_versions=tuple(
                version for module in module_lookup for version in module.versions
            ),
        ),
    )


def _catalogue_filter_options(
    *,
    academic_year_start: int,
    credit_filter_step: Decimal,
    rows: Collection[CourseLookupRow],
    course_academic_years: dict[str, tuple[int, ...]],
    module_lookup: Sequence[CatalogueModuleLookup],
    module_versions: tuple[CatalogueModuleVersionIdentity, ...],
) -> CatalogueFilterOptions:
    """Build the one filter-options value from the catalogue rows and every module version.

    The module academic-year filter defaults to **Any**, and the browser adds the build year to its
    options. The credit-slider step is the configured granularity. The course years are restricted
    to the groups the catalogue serves. The module years are the distinct period years of every
    module version. The credit bounds take the lowest minimum and the highest upper bound over the
    entries of each side. An entry with no
    minimum is skipped, and an absent upper bound counts as the entry's own minimum. The module
    types keep the enum's declared order.
    """
    served_groups = {row.summary.group_id for row in rows}
    served_years = sorted(
        {
            year
            for group_id, years in course_academic_years.items()
            if group_id in served_groups
            for year in years
        }
    )
    module_years = module_period_years(module_lookup)
    course_credits_min, course_credits_max = _credit_bounds(
        [(row.summary.credits_min, row.summary.credits_max) for row in rows]
    )
    module_credits_min, module_credits_max = _credit_bounds(
        [(version.target_credits_min, version.target_credits_max) for version in module_versions]
    )
    return CatalogueFilterOptions(
        academic_year_start=academic_year_start,
        course_academic_years=tuple(served_years),
        module_academic_years=tuple(module_years),
        course_credits_min=course_credits_min,
        course_credits_max=course_credits_max,
        module_credits_min=module_credits_min,
        module_credits_max=module_credits_max,
        credit_filter_step=credit_filter_step,
        module_types=tuple(
            module_type
            for module_type in ModuleType
            if any(version.module_type is module_type for version in module_versions)
        ),
    )


def _credit_bounds(
    values: Sequence[tuple[Decimal | None, Decimal | None]],
) -> tuple[Decimal | None, Decimal | None]:
    """Return the lowest minimum and highest upper bound over entries that state a minimum.

    An entry with no minimum states no credit value and is skipped. An upper bound that is absent
    counts as the entry's own minimum.
    """
    stated = [(low, high) for low, high in values if low is not None]
    if not stated:
        return None, None
    return min(low for low, _high in stated), max(
        low if high is None else high for low, high in stated
    )
