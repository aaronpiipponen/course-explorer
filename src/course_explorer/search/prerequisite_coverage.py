"""Read-only composition for the Search tab's Prerequisites covered filter.

The filter answers which courses pass one coverage mode against a chosen basis. It composes the
existing next-course command, so the eligibility rule, the candidate reads and the shared report
cache keep their one owner, and adds the courses that cannot be judged: a course whose selected
representative version has no stored official prerequisite option, or that has no representative, is
omitted from the next-course list, though in search it passes every coverage mode. A course whose
only options cannot be resolved to concrete courses is excluded, because the system cannot know
whether it is covered. A basis course passes, because
hiding completed or selected courses is the separate Hide completed and Hide selected filter's work.

``PrerequisiteCoverage`` owns three coverage sets beside the next-course report: the active and all
optionless sets and the inferred-expression set. A serving process holds one instance for its whole
lifetime, so each set's read runs once per served dataset rather than once per request. The report
is request-local and writes nothing.
"""

from __future__ import annotations

from collections.abc import Collection
from functools import cached_property
from typing import cast

from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session, sessionmaker

from course_explorer.config import (
    DatabaseSettings,
    SearchSettings,
    load_database_settings,
)
from course_explorer.curriculum_repository import CurriculumRepository
from course_explorer.instance import UniversityMetadata
from course_explorer.next_courses.commands import run_next_courses_command
from course_explorer.next_courses.report_cache import NextCourseReportCache
from course_explorer.next_courses.service import DiscoveryBasis
from course_explorer.prerequisite.commands import PrerequisiteCalculationBasis
from course_explorer.prerequisite.repository import InferredPrerequisiteRepository
from course_explorer.search.lookup import DisplayLanguage
from course_explorer.search.projection import LookupProjection


class PrerequisitesCoveredReport(BaseModel):
    """Every canonical course identity that passes one coverage mode under one basis."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    group_ids: tuple[str, ...]


class PrerequisiteCoverage:
    """The three coverage sets of one served dataset and the language that orders its report.

    ``optionless_active`` and ``optionless_all`` hold the canonical courses whose selected
    representative version has no stored official prerequisite option, including a course with no
    representative, and ``with_inferred_expression`` holds the targets that carry a stored inferred
    expression. Each set is read on its first use and retained for the instance's lifetime, which is
    one served dataset identity.
    """

    def __init__(self, factory: sessionmaker[Session], university: UniversityMetadata) -> None:
        self._factory = factory
        self._university = university

    @cached_property
    def optionless_active(self) -> frozenset[str]:
        """Return the active courses whose selected representative version has no stored official
        prerequisite option, including a course with no representative.
        """
        return frozenset(
            CurriculumRepository(
                self._factory, university=self._university
            ).list_courses_without_official_prerequisite_options(active_only=True)
        )

    @cached_property
    def optionless_all(self) -> frozenset[str]:
        """Return every course whose selected representative version has no stored official
        prerequisite option, including a course with no representative.
        """
        return frozenset(
            CurriculumRepository(
                self._factory, university=self._university
            ).list_courses_without_official_prerequisite_options(active_only=False)
        )

    @cached_property
    def with_inferred_expression(self) -> frozenset[str]:
        """Return the targets that carry a stored inferred prerequisite expression."""
        return frozenset(InferredPrerequisiteRepository(self._factory).group_ids_with_expression())

    @cached_property
    def display_language(self) -> DisplayLanguage:
        """Return the university's first display fallback language.

        The coverage answer carries group identities alone, so the language only orders the
        next-course report this command discards.
        """
        return cast(DisplayLanguage, next(iter(self._university.display_fallback)))


def run_prerequisites_covered_command(
    *,
    coverage: PrerequisiteCoverage,
    selected_courses: Collection[str] = (),
    completed_courses: Collection[str] = (),
    basis: str = "completed",
    mode: str = "all",
    include_inferred: bool = False,
    active_only: bool = True,
    database_settings: DatabaseSettings | None = None,
    report_cache: NextCourseReportCache | None = None,
    search_settings: SearchSettings | None = None,
    projection: LookupProjection | None = None,
    session_factory: sessionmaker[Session] | None = None,
) -> PrerequisitesCoveredReport:
    """Return the courses that pass one coverage mode, plus the courses it cannot judge.

    The next-course command answers the eligibility of every course it can compile, and its chosen
    basis set is added unchanged, so a basis course always passes. A course whose selected
    representative version has no stored official prerequisite option, including a course with no
    representative, passes every mode: with nothing required it is always covered. A course whose
    stored options exist but resolve to no concrete course is left out, because the system cannot
    know whether it is covered. When inference is on, the official optionless set loses every
    course that carries an inferred expression, so an inferred course is judged by the eligibility
    read rather than counted as unjudgeable. An empty basis returns the optionless set alone. An
    unsupported basis fails before any settings load. The next-course report and its caches keep
    their one owner, and the imposed site switches are the route's, not this command's.
    """
    normalized_basis = PrerequisiteCalculationBasis(basis)
    resolved_settings = (
        database_settings if database_settings is not None else load_database_settings()
    )
    report = run_next_courses_command(
        selected_courses=selected_courses,
        completed_courses=completed_courses,
        basis=normalized_basis,
        mode=mode,
        display_language=coverage.display_language,
        include_inferred=include_inferred,
        active_only=active_only,
        database_settings=resolved_settings,
        report_cache=report_cache,
        search_settings=search_settings,
        projection=projection,
        session_factory=session_factory,
    )
    eligible = {result.course.group_id for result in report.results}
    chosen = (
        report.selected_group_ids
        if report.basis == DiscoveryBasis.SELECTED
        else report.completed_group_ids
    )
    official = set(coverage.optionless_active if active_only else coverage.optionless_all)
    if include_inferred:
        official -= set(coverage.with_inferred_expression)
    return PrerequisitesCoveredReport(group_ids=tuple(sorted(official | eligible | set(chosen))))
