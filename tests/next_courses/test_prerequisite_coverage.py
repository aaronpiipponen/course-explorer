"""Command contract for the Search tab's Prerequisites covered composition.

The next-course report and the coverage owner's three sets are substituted at their seams. The
composition and the set arithmetic are real.
"""

from __future__ import annotations

from types import SimpleNamespace

import pytest

from course_explorer.next_courses.service import DiscoveryBasis
from course_explorer.search import prerequisite_coverage as command_module


def _report(
    *,
    basis: DiscoveryBasis,
    eligible: tuple[str, ...],
    selected: tuple[str, ...],
    completed: tuple[str, ...],
) -> SimpleNamespace:
    """Build one next-course report stand-in from its chosen basis and identity sets."""
    return SimpleNamespace(
        results=tuple(
            SimpleNamespace(course=SimpleNamespace(group_id=group_id)) for group_id in eligible
        ),
        basis=basis,
        selected_group_ids=selected,
        completed_group_ids=completed,
    )


def test_prerequisites_covered_adds_courses_without_options_and_the_basis(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The reported set is the eligible, optionless and chosen-basis union under the inference scope."""
    completed_report = _report(
        basis=DiscoveryBasis.COMPLETED,
        eligible=("eligible-x",),
        selected=("basis-a", "basis-b"),
        completed=("basis-a",),
    )
    selected_report = _report(
        basis=DiscoveryBasis.SELECTED,
        eligible=("eligible-x",),
        selected=("basis-a", "basis-b"),
        completed=("basis-a",),
    )
    empty_report = _report(
        basis=DiscoveryBasis.COMPLETED,
        eligible=(),
        selected=(),
        completed=(),
    )
    reports = iter((completed_report, selected_report, empty_report, completed_report))
    calls: list[dict[str, object]] = []

    def report_for(**kwargs: object) -> SimpleNamespace:
        calls.append(kwargs)
        return next(reports)

    monkeypatch.setattr(command_module, "run_next_courses_command", report_for)

    inferred_reads: list[bool] = []

    class _Coverage:
        display_language = "en"

        @property
        def optionless_active(self) -> tuple[str, ...]:
            return ("optionless-p", "basis-a")

        @property
        def optionless_all(self) -> tuple[str, ...]:
            return ("optionless-p", "basis-a", "optionless-inactive")

        @property
        def with_inferred_expression(self) -> tuple[str, ...]:
            inferred_reads.append(True)
            return ("optionless-p",)

    coverage = _Coverage()

    def run(*, basis: str, include_inferred: bool = False):
        return command_module.run_prerequisites_covered_command(
            selected_courses=("basis-a", "basis-b"),
            completed_courses=("basis-a",),
            basis=basis,
            coverage=coverage,
            include_inferred=include_inferred,
            database_settings=object(),
        )

    # A completed basis adds its completed identities, and a basis course that is also optionless
    # appears once. The optionless course has no official option anywhere, so search keeps it.
    completed = run(basis="completed")
    assert completed.group_ids == ("basis-a", "eligible-x", "optionless-p")
    assert calls[-1]["active_only"] is True
    assert calls[-1]["display_language"] == "en"
    assert inferred_reads == []

    # A selected basis adds every selected identity, including the ones that are not completed.
    assert run(basis="selected").group_ids == (
        "basis-a",
        "basis-b",
        "eligible-x",
        "optionless-p",
    )

    # An empty chosen basis answers the optionless set alone.
    assert run(basis="completed").group_ids == ("basis-a", "optionless-p")

    # With inference on, a course that carries an inferred expression stops counting as optionless,
    # because the eligibility read judges it instead.
    assert run(basis="completed", include_inferred=True).group_ids == ("basis-a", "eligible-x")
    assert inferred_reads == [True]
    assert calls[-1]["include_inferred"] is True

    # The filter keeps its two-value basis, so a custom basis is refused before any read.
    with pytest.raises(ValueError):
        run(basis="custom")
