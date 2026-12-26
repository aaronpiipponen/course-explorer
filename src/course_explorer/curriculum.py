"""Product-neutral immutable read DTOs for official normalized curriculum data."""

from __future__ import annotations

from collections.abc import Collection, Iterable, Mapping, Sequence
from datetime import date
from decimal import Decimal
from typing import Protocol

from pydantic import BaseModel, ConfigDict, Field, field_validator

from course_explorer.enums import (
    ModuleRuleType,
    ModuleType,
    OfficialTextField,
    PrerequisiteMemberType,
    PrerequisiteRequirementKind,
)
from course_explorer.instance import official_display_names
from course_explorer.validation import SHA256_PATTERN as _HEX_256


class _CatalogueModel(BaseModel):
    """Frozen, closed DTO base for the official curriculum read contract."""

    model_config = ConfigDict(extra="forbid", frozen=True)


class CataloguePrerequisiteMember(_CatalogueModel):
    """One ordered canonical course or module member of an official prerequisite option."""

    member_index: int = Field(ge=0)
    member_type: PrerequisiteMemberType
    referenced_group_id: str


class CataloguePrerequisiteOption(_CatalogueModel):
    """One ordered AND option in an official compulsory/recommended prerequisite expression."""

    option_index: int = Field(ge=0)
    requirement_kind: PrerequisiteRequirementKind
    members: tuple[CataloguePrerequisiteMember, ...]


class CatalogueSubstitutionMember(_CatalogueModel):
    """One ordered course-group member of a directional official substitution option."""

    member_index: int = Field(ge=0)
    course_group_id: str
    credits: Decimal | None = None


class CatalogueSubstitutionOption(_CatalogueModel):
    """One ordered AND option in a directional official substitution expression."""

    option_index: int = Field(ge=0)
    members: tuple[CatalogueSubstitutionMember, ...]


class CatalogueCourseVersion(_CatalogueModel):
    """One exact official course version and its normalized official structures."""

    source_version_id: str
    source_hash: str
    code: str
    texts: dict[OfficialTextField, dict[str, str]]
    credits_min: Decimal | None
    credits_max: Decimal | None = None
    official_url: str
    document_state: str | None
    validity_start: date | None = None
    validity_end: date | None = None
    curriculum_period_ids: tuple[str, ...]
    prerequisite_options: tuple[CataloguePrerequisiteOption, ...]
    substitution_options: tuple[CatalogueSubstitutionOption, ...]


class CatalogueCourse(_CatalogueModel):
    """Canonical course identity, persisted activity context, and selected representative."""

    group_id: str
    first_listed_academic_year_start: int | None = None
    last_listed_academic_year_start: int | None = None
    is_active: bool
    activity_as_of_academic_year_start: int = Field(gt=0)
    activity_window_years: int = Field(gt=0)
    representative: CatalogueCourseVersion | None = None


class CatalogueCourseActivity(_CatalogueModel):
    """The four canonical activity columns a scoped membership read needs.

    Publication and group reconciliation compare only identity and the live activity snapshot, so
    this closed projection avoids loading a full official course and its representative structures.
    """

    group_id: str
    is_active: bool
    activity_as_of_academic_year_start: int = Field(gt=0)
    activity_window_years: int = Field(gt=0)

    @field_validator("group_id")
    @classmethod
    def reject_blank_group_id(cls, value: str) -> str:
        """Require a nonblank canonical course identity."""
        if not value.strip():
            raise ValueError("activity group_id must not be blank")
        return value


class CatalogueRepresentativeTeachingText(_CatalogueModel):
    """Official-only detached projection of one selected representative's identity and teaching cells.

    The translation import validator consumes only the selected source identity and the official
    name/content/outcomes cells. This closed projection carries exactly those fields instead of a
    full `CatalogueCourseVersion`, so validation never materializes prerequisite, substitution,
    source-hash, code, period, or activity structures.
    """

    source_version_id: str
    texts: dict[OfficialTextField, dict[str, str]]


class CatalogueTeachingCourseVersion(CatalogueRepresentativeTeachingText):
    """One selected representative's teaching-text projection plus its source hash and code.

    Teaching-text consumers that also compare the selected source identity need the exact
    representative hash and code. This closed projection adds exactly those two fields and no
    official prerequisite, substitution, credit, period, or URL structure. ``texts`` holds the
    requested official fields: name, content and outcomes for teaching reads, all five for prompt
    reads.
    """

    source_hash: str
    code: str


class CatalogueTeachingCourse(CatalogueCourseActivity):
    """Canonical activity context with the selected representative's teaching-text projection.

    ``representative.texts`` holds the requested official fields, name, content and outcomes for
    teaching reads, all five for prompt reads.
    """

    representative: CatalogueTeachingCourseVersion | None


class CatalogueTeachingTextInput(_CatalogueModel):
    """One canonical course's group ID plus its official selected representative text, if any.

    This is the input the shared teaching-text resolver consumes for a projected coverage read: it
    carries the identity and the official text the resolver reads.
    """

    group_id: str
    representative: CatalogueRepresentativeTeachingText | None


class CourseSummary(_CatalogueModel):
    """One shared product-neutral official summary reused by every course-returning service.

    Both displayed names are the university map's projection for each interface language.
    `course_summary()` maps it from the official read seam and the held display policy only.
    """

    group_id: str
    name_fi: str | None = None
    name_en: str | None = None
    code: str
    credits_min: Decimal | None
    credits_max: Decimal | None = None
    is_active: bool
    official_url: str

    @field_validator("group_id", "code", "official_url")
    @classmethod
    def reject_blank_text(cls, value: str) -> str:
        """Require nonblank canonical identity and official locator values."""
        if not value.strip():
            raise ValueError("summary group_id, code, and official_url must not be blank")
        return value

    @field_validator("name_fi", "name_en")
    @classmethod
    def reject_blank_optional_name(cls, value: str | None) -> str | None:
        """Reject a blank displayed summary name."""
        if value is not None and not value.strip():
            raise ValueError("summary localized names must be None or nonblank")
        return value


def is_within_activity_window(
    academic_year_start: int,
    *,
    current_academic_year_start: int,
    activity_window_years: int,
) -> bool:
    """Return whether one academic year lies in the inclusive configured activity window.

    The window starts at ``current_academic_year_start - activity_window_years + 1`` and ends at the
    current year. Normalization and the catalogue read share this one bound so a course's active
    status is decided identically everywhere.
    """
    return (
        current_academic_year_start - activity_window_years + 1
        <= academic_year_start
        <= current_academic_year_start
    )


def course_summary_from_fields(
    *,
    group_id: str,
    is_active: bool,
    names: Mapping[str, str],
    display_fallback: Mapping[str, Sequence[str]],
    code: str,
    credits_min: Decimal | None,
    credits_max: Decimal | None,
    official_url: str,
) -> CourseSummary:
    """Build the one shared summary from exact official names and the configured display policy.

    The field-to-summary mapping lives here so every read (a full `CatalogueCourse` or a
    column projection) produces the identical DTO from one source of truth.
    """
    displayed = official_display_names(names, display_fallback=display_fallback)
    return CourseSummary(
        group_id=group_id,
        name_fi=displayed["fi"],
        name_en=displayed["en"],
        code=code,
        credits_min=credits_min,
        credits_max=credits_max,
        is_active=is_active,
        official_url=official_url,
    )


def course_summary(
    course: CatalogueCourse, *, display_fallback: Mapping[str, Sequence[str]]
) -> CourseSummary:
    """Copy only the selected representative's official summary fields into one shared DTO."""
    if course.representative is None:
        raise ValueError(f"course {course.group_id} has no selected representative")
    version = course.representative
    return course_summary_from_fields(
        group_id=course.group_id,
        is_active=course.is_active,
        names=version.texts.get(OfficialTextField.NAME, {}),
        display_fallback=display_fallback,
        code=version.code,
        credits_min=version.credits_min,
        credits_max=version.credits_max,
        official_url=version.official_url,
    )


class RepresentedCourseSummary(_CatalogueModel):
    """One represented course's shared summary plus the exact representative identity.

    Search pairs durable semantic scores with the current representative, so it needs only the
    summary and the representative's `source_version_id`/`source_hash`. A column
    projection supplies exactly these fields without materializing a full `CatalogueCourse`.
    """

    summary: CourseSummary
    source_version_id: str
    source_hash: str

    @field_validator("source_version_id")
    @classmethod
    def reject_blank_source_id(cls, value: str) -> str:
        """Require a nonblank exact official representative identity."""
        if not value.strip():
            raise ValueError("represented summary source_version_id must not be blank")
        return value

    @field_validator("source_hash")
    @classmethod
    def validate_source_hash(cls, value: str) -> str:
        """Require the exact 64-character lowercase hexadecimal source hash."""
        if _HEX_256.fullmatch(value) is None:
            raise ValueError(
                "represented summary source_hash must be 64 lowercase hexadecimal characters"
            )
        return value


class CatalogueModuleRule(_CatalogueModel):
    """Recursive typed official module-rule node, including unrestricted selections."""

    node_type: ModuleRuleType
    sibling_position: int = Field(ge=0)
    local_id: str | None = None
    require_min: int | None = Field(default=None, ge=0)
    require_max: int | None = Field(default=None, ge=0)
    all_mandatory: bool | None = None
    description: dict[str, str] | None = None
    credits_min: Decimal | None = None
    credits_max: Decimal | None = None
    count_min: int | None = Field(default=None, ge=0)
    count_max: int | None = Field(default=None, ge=0)
    referenced_group_id: str | None = None
    children: tuple[CatalogueModuleRule, ...] = ()


class CatalogueCurriculumPeriod(_CatalogueModel):
    """One official academic period membership with its explicit academic year."""

    id: str
    academic_year_start: int = Field(gt=0)

    @field_validator("id")
    @classmethod
    def reject_blank_id(cls, value: str) -> str:
        """Require a nonblank official period identity."""
        if not value.strip():
            raise ValueError("curriculum period id must not be blank")
        return value


class CatalogueModuleVersionIdentity(_CatalogueModel):
    """The official module-version identity, names, credits, validity and memberships a lookup reads.

    It carries exactly the fields module name/code lookup, module-version selection and display
    read, so a repository projection and a full `CatalogueModuleVersion` expose one shared identity
    shape. ``target_credits_min`` and ``target_credits_max`` are the version's official target credit
    range, and each is ``None`` when the version states none.
    """

    source_version_id: str
    module_type: ModuleType
    code: str | None = None
    names: dict[str, str]
    target_credits_min: Decimal | None = None
    target_credits_max: Decimal | None = None
    validity_start: date | None = None
    validity_end: date | None = None
    curriculum_periods: tuple[CatalogueCurriculumPeriod, ...]


class CatalogueModuleVersion(CatalogueModuleVersionIdentity):
    """One exact official module version and its complete typed rule tree."""

    source_hash: str
    document_state: str | None
    rule: CatalogueModuleRule | None = None


class CatalogueModule(_CatalogueModel):
    """Canonical module identity with all exact versions sorted by source ID."""

    group_id: str
    versions: tuple[CatalogueModuleVersion, ...]


class CatalogueModuleLookup(_CatalogueModel):
    """Canonical module identity with only the projected versions a name lookup consumes."""

    group_id: str
    versions: tuple[CatalogueModuleVersionIdentity, ...]


class ModuleSummary(_CatalogueModel):
    """One canonical module's selected official version summary for a narrowing lookup.

    It carries only the official identity, module type, code, both displayed summary names and the
    selected version's target credit range. Modules have no activity flag, official URL, rule tree or
    provenance hash, so none is invented here. ``credits_min`` and ``credits_max`` are ``None`` when
    the version states no target credits.
    """

    group_id: str
    source_version_id: str
    module_type: ModuleType
    code: str | None = None
    name_fi: str | None = None
    name_en: str | None = None
    credits_min: Decimal | None = None
    credits_max: Decimal | None = None


def module_version_candidates[T: CatalogueModuleVersionIdentity](
    versions: Sequence[T], *, academic_year_start: int
) -> tuple[T, ...]:
    """Return every module version usable for one academic year, preserving input order.

    An exact academic-year membership always wins. Only when none exists are membership-free
    versions whose own validity bounds contain the requested year considered. This selects the
    candidate set, never an arbitrary winner: an empty result is missing and more than one is
    ambiguous, so a version tied to another year is never a silent fallback.
    """
    exact_memberships = tuple(
        version
        for version in versions
        if any(
            period.academic_year_start == academic_year_start
            for period in version.curriculum_periods
        )
    )
    if exact_memberships:
        return exact_memberships
    return tuple(
        version
        for version in versions
        if not version.curriculum_periods
        and (version.validity_start is None or version.validity_start.year <= academic_year_start)
        and (version.validity_end is None or academic_year_start <= version.validity_end.year)
    )


def module_version_selection[T: CatalogueModuleVersionIdentity](
    versions: Sequence[T], *, academic_year_start: int
) -> tuple[T, ...]:
    """Return the module version policy's versions for one academic year: the strict candidates
    when any exist, otherwise the one fallback version.
    """
    candidates = module_version_candidates(versions, academic_year_start=academic_year_start)
    if candidates:
        return candidates
    return module_version_fallback(versions, academic_year_start=academic_year_start)


def module_period_years(modules: Iterable[CatalogueModuleLookup]) -> tuple[int, ...]:
    """Return the sorted distinct curriculum-period years of every module version.

    Every stored version's memberships count, so the years describe the whole module catalogue.
    """
    return tuple(
        sorted(
            {
                period.academic_year_start
                for module in modules
                for version in module.versions
                for period in version.curriculum_periods
            }
        )
    )


def module_year_universe(
    modules: Iterable[CatalogueModuleLookup], *, academic_year_start: int
) -> tuple[int, ...]:
    """Return the module period years together with the build year, sorted.

    The build year belongs to the universe even when no version states it as a period, so every
    version projectable at the build year holds it.
    """
    return tuple(sorted({*module_period_years(modules), academic_year_start}))


def module_version_years(
    versions: Sequence[CatalogueModuleVersionIdentity], *, academic_years: Sequence[int]
) -> dict[str, tuple[int, ...]]:
    """Return each version's sorted years under the shared candidate policy, keyed by version id.

    A version's years are the supplied academic years for which the version is one of its group's
    candidates. A version eligible in none of them maps to an empty tuple.
    """
    years_by_version: dict[str, list[int]] = {version.source_version_id: [] for version in versions}
    for year in sorted(academic_years):
        for candidate in module_version_candidates(versions, academic_year_start=year):
            years_by_version[candidate.source_version_id].append(year)
    return {version_id: tuple(years) for version_id, years in years_by_version.items()}


def module_projection_year(years: Sequence[int], *, academic_year_start: int) -> int:
    """Return the newest year at or before the build year, otherwise the earliest year.

    The caller passes a version's non-empty years, so a version eligible at the build year
    projects at it.
    """
    earlier = [year for year in years if year <= academic_year_start]
    return max(earlier) if earlier else min(years)


def module_version_fallback[T: CatalogueModuleVersionIdentity](
    versions: Sequence[T], *, academic_year_start: int
) -> tuple[T, ...]:
    """Return the one version to show when none belongs to the academic year.

    The earliest version after the requested year wins. Only when every version is earlier does the
    latest version before it win. A same-year tie picks the greatest `source_version_id`, matching
    the deterministic representative-ID tie.
    """
    if not versions:
        return ()
    later: list[tuple[int, T]] = []
    earlier: list[tuple[int, T]] = []
    for version in versions:
        years = _version_ordering_years(version)
        later_years = tuple(year for year in years if year > academic_year_start)
        if later_years:
            later.append((min(later_years), version))
        earlier_years = tuple(year for year in years if year < academic_year_start)
        if earlier_years:
            earlier.append((max(earlier_years), version))
    if later:
        best_year = min(year for year, _ in later)
        tied = tuple(version for year, version in later if year == best_year)
        return (max(tied, key=lambda version: version.source_version_id),)
    if earlier:
        best_year = max(year for year, _ in earlier)
        tied = tuple(version for year, version in earlier if year == best_year)
        return (max(tied, key=lambda version: version.source_version_id),)
    return ()


def _version_ordering_years(version: CatalogueModuleVersionIdentity) -> tuple[int, ...]:
    """Return the years that place one module version relative to a requested year."""
    period_years = tuple(period.academic_year_start for period in version.curriculum_periods)
    if period_years:
        return period_years
    years: list[int] = []
    if version.validity_start is not None:
        years.append(version.validity_start.year)
    if version.validity_end is not None:
        years.append(version.validity_end.year)
    return tuple(years)


def module_version_year_tag(
    version: CatalogueModuleVersionIdentity, *, academic_year_start: int
) -> int | None:
    """Return the academic year a version shown outside the current year is tagged with."""
    if module_version_candidates((version,), academic_year_start=academic_year_start):
        return None
    years = _version_ordering_years(version)
    later = tuple(year for year in years if year > academic_year_start)
    if later:
        return min(later)
    earlier = tuple(year for year in years if year < academic_year_start)
    if earlier:
        return max(earlier)
    return None


class CatalogueSummary(_CatalogueModel):
    """Database-backed counts for the normalized official catalogue."""

    curriculum_period_count: int = Field(ge=0)
    canonical_course_count: int = Field(ge=0)
    active_course_count: int = Field(ge=0)
    course_version_count: int = Field(ge=0)
    canonical_module_count: int = Field(ge=0)
    module_version_count: int = Field(ge=0)


class CurriculumRead(Protocol):
    """Stable read-only handoff consumed by other curriculum features."""

    def list_courses(self, *, active_only: bool | None = None) -> tuple[CatalogueCourse, ...]: ...

    def list_teaching_courses(
        self, *, active_only: bool | None = None
    ) -> tuple[CatalogueTeachingCourse, ...]: ...

    def list_prompt_courses(self) -> tuple[CatalogueTeachingCourse, ...]: ...

    def list_teaching_text_inputs(self) -> tuple[CatalogueTeachingTextInput, ...]: ...

    def list_modules(self) -> tuple[CatalogueModule, ...]: ...

    def list_module_lookup(self) -> tuple[CatalogueModuleLookup, ...]: ...

    def list_represented_summaries(
        self, *, active_only: bool | None = None
    ) -> tuple[RepresentedCourseSummary, ...]: ...

    def get_represented_summaries(
        self, group_ids: Collection[str], *, active_only: bool | None = None
    ) -> tuple[RepresentedCourseSummary, ...]: ...

    def list_course_code_identities(
        self, *, active_only: bool | None = None
    ) -> tuple[tuple[str, str], ...]: ...

    def list_course_academic_years(self) -> dict[str, tuple[int, ...]]:
        """Return each canonical course's sorted distinct curriculum-period academic years."""
        ...

    def summary(self) -> CatalogueSummary: ...


class CurriculumGraphRead(Protocol):
    """Read seam for root-specific graph compilation.

    Graph traversal discovers the courses and modules it references as it goes, so it requests
    exactly those canonical identities instead of the whole catalogue. Both methods return the
    identical DTOs `list_courses`/`list_modules` build, in `group_id` order. A requested identity
    absent from the database is omitted, which leaves the caller's
    `MISSING_COURSE`/`MISSING_MODULE` semantics untouched.
    """

    def get_courses(self, group_ids: Collection[str]) -> tuple[CatalogueCourse, ...]: ...

    def get_modules(self, group_ids: Collection[str]) -> tuple[CatalogueModule, ...]: ...


class CurriculumStructureRead(Protocol):
    """Read seam for projecting one programme/module's official structure.

    Structure projection discovers the modules and courses it references as it walks one selected
    version's rule tree, so it requests exactly those canonical identities instead of the whole
    catalogue. `get_modules` returns the identical full DTOs `list_modules` builds. The summary
    getter returns the shared official `CourseSummary` for the requested canonical courses, omitting
    any unknown or unrepresented identity and applying no activity filter.
    """

    def get_modules(self, group_ids: Collection[str]) -> tuple[CatalogueModule, ...]: ...

    def get_course_summaries(self, group_ids: Collection[str]) -> tuple[CourseSummary, ...]: ...


class CurriculumDiscoveryRead(CurriculumGraphRead, Protocol):
    """Read seam for next-course candidate discovery.

    Discovery asks two reverse questions that no forward graph read can answer cheaply: which
    canonical courses offer an official substitution option naming a chosen basis course, and which
    canonical courses carry a direct official prerequisite option referencing one of those source
    courses (directly or through a module that can contain one). Both return only sorted distinct
    canonical `group_id` strings (never payloads or ORM entities), and an empty scope returns `()`
    before any I/O. The results are candidate supersets across stored official versions, never
    completion state: the current compiler alone decides satisfaction, and old versions or partly
    matched substitutions may overselect.
    """

    def get_substitution_source_group_ids(
        self, member_group_ids: Collection[str]
    ) -> tuple[str, ...]: ...

    def get_prerequisite_candidate_group_ids(
        self, source_group_ids: Collection[str], *, active_only: bool
    ) -> tuple[str, ...]: ...

    def list_courses_without_official_prerequisite_options(
        self, *, active_only: bool
    ) -> tuple[str, ...]:
        """Return canonical courses whose selected representative has no official prerequisite option."""
        ...
