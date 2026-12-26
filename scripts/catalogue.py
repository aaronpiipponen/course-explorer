"""Full official catalogue: canonical courses and every stored module version as one JSON report.

Usage:
    uv run python scripts/catalogue.py
"""

import argparse
from collections.abc import Sequence

from _checkout_source import install


def main(argv: Sequence[str] | None = None) -> int:
    """Parse no arguments, delegate once, and print one JSON report line."""
    install()
    from course_explorer.search.lookup_commands import run_catalogue_command

    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args(argv)
    report = run_catalogue_command(all_versions=True)
    print(report.model_dump_json())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
