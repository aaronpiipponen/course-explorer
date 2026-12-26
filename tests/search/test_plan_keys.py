"""Proof that the served plan-link keys match the format and refuse a collision."""

import pytest

from course_explorer.plan_keys import build_plan_keys, plan_key
from course_explorer.search.lookup_commands import (
    CatalogueReport,
    NarrowingCourse,
    NarrowingModule,
    NarrowingModuleVersion,
)


def _report() -> CatalogueReport:
    return CatalogueReport(
        courses=(
            NarrowingCourse(
                group_id="course-a",
                code="A",
                name_fi=None,
                name_en="Course A",
                credits_min=None,
                is_active=True,
            ),
        ),
        modules=(
            NarrowingModule(
                group_id="module-a",
                candidates=(
                    NarrowingModuleVersion(
                        source_version_id="module-a",
                        module_type="StudyModule",
                        curriculum_periods=(),
                        selected_by_policy=True,
                    ),
                ),
            ),
            NarrowingModule(
                group_id="module-b",
                candidates=(
                    NarrowingModuleVersion(
                        source_version_id="module-b-v1",
                        module_type="StudyModule",
                        curriculum_periods=(),
                        selected_by_policy=True,
                    ),
                ),
            ),
        ),
        filter_options={
            "academic_year_start": 2026,
            "course_academic_years": [],
            "module_academic_years": [],
            "course_credits_min": None,
            "course_credits_max": None,
            "module_credits_min": None,
            "module_credits_max": None,
            "credit_filter_step": "0.5",
            "module_types": [],
        },
    )


def test_plan_keys_match_the_format_and_refuse_a_collision(monkeypatch: pytest.MonkeyPatch) -> None:
    assert plan_key("").hex() == "cbf29ce484"
    assert plan_key("a").hex() == "af63dc4c86"
    assert plan_key("abc").hex() == "e71fa21905"
    assert plan_key("otm-course-0001").hex() == "e1a0d4c194"

    report = _report()
    keys = build_plan_keys(report)
    expected = b"".join(
        sorted(
            {
                plan_key("course-a"),
                plan_key("module-a"),
                plan_key("module-b"),
                plan_key("module-b-v1"),
            }
        )
    )
    assert keys == expected
    assert len(keys) == 20

    monkeypatch.setattr("course_explorer.plan_keys.plan_key", lambda _value: b"same!")
    with pytest.raises(ValueError):
        build_plan_keys(report)
