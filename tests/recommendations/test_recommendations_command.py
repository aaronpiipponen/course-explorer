"""Recommendation command contracts for input validation and an empty basis report."""

from __future__ import annotations

import pytest

from course_explorer.config import SearchSettings
from course_explorer.recommendations import commands as command_module
from tests.support import settings_factory


def test_recommendations_command_preserves_validation_and_empty_basis(monkeypatch) -> None:
    """Validation runs first. An empty basis returns its report without embedding I/O."""

    monkeypatch.setattr(
        command_module,
        "load_search_settings",
        lambda: settings_factory(SearchSettings),
    )
    with pytest.raises(ValueError):
        command_module.run_recommendations_command(
            selected_courses=(" ",),
            display_language="en",
            shared_store=object(),
            projection=object(),
        )

    report = command_module.run_recommendations_command(
        display_language="en",
        shared_store=object(),
        projection=object(),
    )
    assert report.similarity_results == ()
    custom = command_module.run_recommendations_command(
        display_language="en",
        basis="custom",
        shared_store=object(),
        projection=object(),
    )
    assert custom.similarity_results == ()
