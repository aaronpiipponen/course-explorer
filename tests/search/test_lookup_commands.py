"""Command contracts for the official catalogue and course summaries."""

from __future__ import annotations

from contextlib import contextmanager

import pytest

from course_explorer.config import DatabaseSettings
from course_explorer.curriculum import (
    CatalogueCurriculumPeriod,
)
from course_explorer.enums import ModuleType
from course_explorer.search import lookup_commands as command_module
from tests.search._lookup_support import module_lookup, module_version
from tests.support import (
    FakeCurriculum,
    course,
    represented_rows,
    settings_factory,
    version,
)


def test_catalogue_command_maps_minimal_projection_and_empty_summaries_shortcut(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The catalogue report carries course and module candidate fields, and an empty summaries
    request returns no results.
    """
    active = course(
        "course-group-b",
        version("source-b", name_fi="Beeta", name_en="Beta", code="B.1"),
    )
    inactive = course(
        "course-group-a",
        version("source-a", name_fi="Alfa", name_en="Alpha", code="A.1"),
        is_active=False,
    )
    curriculum = FakeCurriculum(
        (active, inactive),
        summaries_by_activity={None: represented_rows((active, inactive))},
        module_lookup=(
            module_lookup(
                "module-group-a",
                module_version(
                    "module-a-v1",
                    module_type=ModuleType.DEGREE_PROGRAMME,
                    code="DP.A",
                    name_fi="Ohjelma",
                    name_en="Degree",
                    curriculum_periods=(
                        CatalogueCurriculumPeriod(id="period-2026", academic_year_start=2026),
                    ),
                ),
                module_version(
                    "module-a-v0",
                    module_type=ModuleType.DEGREE_PROGRAMME,
                    code="DP.A-OLD",
                    name_fi="Vanha ohjelma",
                    name_en="Old degree",
                    curriculum_periods=(
                        CatalogueCurriculumPeriod(id="period-2024", academic_year_start=2024),
                    ),
                ),
            ),
            # A module with no current-year version keeps its latest earlier version.
            module_lookup(
                "module-group-b",
                module_version(
                    "module-b-v1",
                    module_type=ModuleType.DEGREE_PROGRAMME,
                    code="DP.B",
                    name_fi="Ohjelma B",
                    name_en="Degree B",
                    curriculum_periods=(
                        CatalogueCurriculumPeriod(id="period-2024", academic_year_start=2024),
                    ),
                ),
            ),
        ),
        course_academic_years={
            "course-group-a": (2025, 2026),
            "course-group-b": (2026,),
            "course-group-elsewhere": (2024,),
        },
    )
    settings = settings_factory(DatabaseSettings)

    @contextmanager
    def _context(_settings: DatabaseSettings, **_kwargs):
        yield object()

    monkeypatch.setattr(
        command_module, "CurriculumRepository", lambda _factory, **_kwargs: curriculum
    )
    monkeypatch.setattr(command_module, "_database_context", _context)
    monkeypatch.setattr(command_module, "load_database_settings", lambda: settings)

    report = command_module.run_catalogue_command()

    payload = report.model_dump(mode="json")
    # Only the narrowing fields leave the projection: no URL, source identity, text or prerequisite.
    assert payload["courses"] == [
        {
            "group_id": "course-group-a",
            "code": "A.1",
            "name_fi": "Alfa",
            "name_en": "Alpha",
            "credits_min": "5",
            "credits_max": None,
            "is_active": False,
        },
        {
            "group_id": "course-group-b",
            "code": "B.1",
            "name_fi": "Beeta",
            "name_en": "Beta",
            "credits_min": "5",
            "credits_max": None,
            "is_active": True,
        },
    ]
    assert payload["modules"] == [
        {
            "group_id": "module-group-a",
            "candidates": [
                {
                    "source_version_id": "module-a-v1",
                    "module_type": "DegreeProgramme",
                    "code": "DP.A",
                    "name_fi": "Ohjelma",
                    "name_en": "Degree",
                    "validity_start": None,
                    "validity_end": None,
                    "curriculum_periods": [{"id": "period-2026", "academic_year_start": 2026}],
                    "selected_by_policy": True,
                }
            ],
        },
        {
            "group_id": "module-group-b",
            "candidates": [
                {
                    "source_version_id": "module-b-v1",
                    "module_type": "DegreeProgramme",
                    "code": "DP.B",
                    "name_fi": "Ohjelma B",
                    "name_en": "Degree B",
                    "validity_start": None,
                    "validity_end": None,
                    "curriculum_periods": [{"id": "period-2024", "academic_year_start": 2024}],
                    "selected_by_policy": True,
                }
            ],
        },
    ]

    assert payload["filter_options"] == {
        "academic_year_start": 2026,
        "course_academic_years": [2025, 2026],
        "module_academic_years": [2024, 2026],
        "course_credits_min": "5",
        "course_credits_max": "5",
        "module_credits_min": None,
        "module_credits_max": None,
        "credit_filter_step": "0.5",
        "module_types": ["DegreeProgramme"],
    }

    full = command_module.run_catalogue_command(all_versions=True)
    module_a = next(module for module in full.modules if module.group_id == "module-group-a")
    assert [candidate.source_version_id for candidate in module_a.candidates] == [
        "module-a-v1",
        "module-a-v0",
    ]

    assert command_module.run_course_summaries_command(()).results == ()
