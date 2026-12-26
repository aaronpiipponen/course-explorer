"""Recommended courses by one scan of the stored course centroids over a discovery basis.

Usage:
    uv run python scripts/recommendations.py --completed COMP.CS.100 --display-language en

Options:
    --selected CODE              add one selected course, repeatable.
    --completed CODE             add one completed course, repeatable.
    --custom CODE                add one custom-basis course, repeatable.
    --basis {completed,selected,custom}
                                 the calculation basis, default completed.
    --display-language {fi,en}   the report language, required.
    --active-only                restrict candidates to active courses, the default.
    --all-courses                include inactive courses.
"""

from __future__ import annotations

import argparse
from collections.abc import Sequence

from _checkout_source import install


def main(argv: Sequence[str] | None = None) -> int:
    """Parse one recommendation request, delegate once, and print one JSON line."""
    install()
    from course_explorer.recommendations.commands import run_recommendations_command
    from course_explorer.serving_context import open_cli_context

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--selected", action="append", default=[])
    parser.add_argument("--completed", action="append", default=[])
    parser.add_argument("--custom", action="append", default=[])
    parser.add_argument("--basis", choices=("completed", "selected", "custom"), default="completed")
    parser.add_argument("--display-language", choices=("fi", "en"), required=True)
    activity = parser.add_mutually_exclusive_group()
    activity.add_argument("--active-only", dest="active_only", action="store_true")
    activity.add_argument("--all-courses", dest="active_only", action="store_false")
    parser.set_defaults(active_only=True)
    args = parser.parse_args(argv)
    with open_cli_context() as context:
        embeddings = context.artifacts.embedding_reads()
        report = run_recommendations_command(
            selected_courses=args.selected,
            completed_courses=args.completed,
            custom_courses=args.custom,
            basis=args.basis,
            display_language=args.display_language,
            active_only=args.active_only,
            hub=embeddings.hubs[0],
            outcomes_hub=embeddings.hubs[1],
            shared_store=embeddings.shared_store,
            projection=context.projection(),
        )
    print(report.model_dump_json())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
