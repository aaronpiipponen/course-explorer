"""Module search across exact code, substring, fuzzy name and stored-vector semantic match.

Usage:
    uv run python scripts/module_search.py "TIET" --display-language fi
    uv run python scripts/module_search.py "ohjelmointi" --display-language fi
    uv run python scripts/module_search.py "data science" --display-language en --semantic-min-score 0.30

Arguments:
    query                        the query text.
Options:
    --display-language {fi,en}   the language of the official names the search compares.
    --semantic-min-score SCORE   hub-centered cosine floor for semantic matches, -1 to 1.
    --fuzzy-min-score SCORE      fuzzy name score floor, 0 to 100.
    --active-only                leave out modules whose member courses are all inactive.
"""

import argparse
from collections.abc import Sequence
from typing import get_args

from _checkout_source import install


def main(argv: Sequence[str] | None = None) -> int:
    """Parse one query and options, delegate once, and print one JSON report line."""
    install()
    from course_explorer.search.lookup import DisplayLanguage
    from course_explorer.search.module_commands import run_module_search_command
    from course_explorer.serving_context import open_cli_context

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("query")
    parser.add_argument("--display-language", choices=get_args(DisplayLanguage), required=True)
    parser.add_argument("--semantic-min-score", type=float, default=None)
    parser.add_argument("--fuzzy-min-score", type=float, default=None)
    parser.add_argument("--active-only", action="store_true")
    args = parser.parse_args(argv)
    with open_cli_context() as context:
        embeddings = context.artifacts.embeddings
        projection = context.projection()
        report = run_module_search_command(
            args.query,
            display_language=args.display_language,
            semantic_min_score=args.semantic_min_score,
            fuzzy_min_score=args.fuzzy_min_score,
            include_semantic=embeddings is not None,
            include_inactive=not args.active_only,
            embedding_settings=context.embedding,
            hub=None if embeddings is None else embeddings.hubs[0],
            shared_store=None if embeddings is None else embeddings.shared_store,
            projection=projection,
            inactive_only_versions=context.module_reads(projection).inactive_only_versions,
        )
    print(report.model_dump_json())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
