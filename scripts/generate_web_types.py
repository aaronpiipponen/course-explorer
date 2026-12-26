"""Write or check the browser's generated API types, built from the served models.

Usage:
    uv run python scripts/generate_web_types.py
    uv run python scripts/generate_web_types.py --check

Options:
    --check   compare the committed file with the generated text and exit nonzero when they differ.
"""

import argparse
from collections.abc import Sequence
from pathlib import Path

from _checkout_source import install

COMMAND = "uv run python scripts/generate_web_types.py"


def main(argv: Sequence[str] | None = None) -> int:
    """Parse the option, delegate once, and report a stale generated file."""
    install()
    from course_explorer_web.contract import GENERATED_FILE, generate_web_types

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args(argv)
    root = Path(__file__).resolve().parents[1]
    if generate_web_types(root, check=args.check):
        return 0
    print(f"{GENERATED_FILE} is stale. Regenerate it with: {COMMAND}")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
