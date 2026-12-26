"""Proof that the generated browser contract lists every served API route."""

from __future__ import annotations

from collections.abc import Iterator
from typing import Any

from course_explorer_web.app import create_app
from course_explorer_web.contract import CONTRACT


def _walk(routes: Any) -> Iterator[Any]:
    """Yield each route once, descending through an included router's own routes."""
    for route in routes:
        yield route
        nested = getattr(getattr(route, "original_router", None), "routes", None)
        if nested is not None:
            yield from _walk(nested)


def test_every_api_route_is_in_the_contract() -> None:
    """The contract names each served API route."""
    served = {
        (method, route.path)
        for route in _walk(create_app().routes)
        if getattr(route, "path", "").startswith("/api") and hasattr(route, "methods")
        for method in (route.methods or set()) - {"HEAD", "OPTIONS"}
    }
    assert served == {(route.method, route.path) for route in CONTRACT}
