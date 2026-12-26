"""Recommended modules: the module groups closest to one discovery basis.

Usage:
    uv run python scripts/recommended_modules.py --completed COMP.CS.100 --display-language en
    uv run python scripts/recommended_modules.py --custom COMP.CS.100 --basis custom --display-language fi

Options:
    --selected CODE              add one selected course, repeatable.
    --completed CODE             add one completed course, repeatable.
    --custom CODE                add one custom-basis course, repeatable.
    --basis {completed,selected,custom}
                                 the calculation basis, default completed.
    --display-language {fi,en}   the report language, required.
    --min-similarity SCORE       raw cosine floor for the list, -1 to 1. It defaults to the
                                 configured RECOMMENDED_MODULES_MIN_SCORE.
    --active-only                leave out modules whose member courses are all inactive, the default.
    --all-courses                include every module, whatever its members' activity.
"""

from __future__ import annotations

import argparse
from collections.abc import Sequence
from typing import get_args

from _checkout_source import install


def main(argv: Sequence[str] | None = None) -> int:
    """Parse one recommended-modules request, delegate once, and print one JSON line."""
    install()
    from course_explorer.recommendations.module_commands import (
        run_recommended_modules_command,
    )
    from course_explorer.search.lookup import DisplayLanguage
    from course_explorer.serving_context import open_cli_context

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--selected", action="append", default=[])
    parser.add_argument("--completed", action="append", default=[])
    parser.add_argument("--custom", action="append", default=[])
    parser.add_argument("--basis", choices=("completed", "selected", "custom"), default="completed")
    parser.add_argument("--display-language", choices=get_args(DisplayLanguage), required=True)
    parser.add_argument("--min-similarity", type=float, default=None)
    activity = parser.add_mutually_exclusive_group()
    activity.add_argument("--active-only", dest="active_only", action="store_true")
    activity.add_argument("--all-courses", dest="active_only", action="store_false")
    parser.set_defaults(active_only=True)
    args = parser.parse_args(argv)
    with open_cli_context() as context:
        embeddings = context.artifacts.embedding_reads()
        projection = context.projection()
        reads = context.module_reads(projection)
        report = run_recommended_modules_command(
            selected_courses=args.selected,
            completed_courses=args.completed,
            custom_courses=args.custom,
            basis=args.basis,
            display_language=args.display_language,
            min_similarity=args.min_similarity,
            active_only=args.active_only,
            shared_store=embeddings.shared_store,
            projection=projection,
            inactive_only_versions=reads.inactive_only_versions,
            build_year_rows=reads.build_year_rows,
        )
    print(report.model_dump_json())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
