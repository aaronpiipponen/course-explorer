"""Pure ASGI middleware appending one content-free usage record per HTTP request."""

from __future__ import annotations

import time

from starlette.concurrency import run_in_threadpool
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from course_explorer.administration import utc_now
from course_explorer.usage import append_usage_record, rounded_usage_hour
from course_explorer_web.feedback_intake import (
    FEEDBACK_DEFINITION_PATH,
    FEEDBACK_SUBMISSION_PATH,
)
from course_explorer_web.serving import (
    DISCOVERY_ROUTES,
    DOCS_PAGE_ROUTE_PREFIX,
    SHELL_ROUTES,
    route_of,
)

# The two fixed feedback API paths report their own labels like the other API routes do.
_FEEDBACK_ROUTES = frozenset({FEEDBACK_DEFINITION_PATH, FEEDBACK_SUBMISSION_PATH})
_ASSET_ROUTE = "/assets"
_DOCS_PAGE_ROUTE = "/docs/{page}"
_UNMATCHED_ROUTE = "unmatched"


class UsageMiddleware:
    """Append one usage record for every HTTP request after the inner application finishes.

    The front router wraps its forwarding handler with this middleware, so a forwarded response, a
    refusal and a failure each append one line. A non-HTTP scope passes through unchanged. The
    recorded status starts at 500 and is replaced by the inner response's own start status, so an
    unhandled failure records a 500 outcome. The append runs in a worker thread, so a report
    holding the usage file's lock cannot block the serving event loop, and application failures
    keep propagating to the caller.
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        hour = rounded_usage_hour(utc_now())
        started = time.perf_counter()
        status = 500

        async def observe_response(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
            await send(message)

        try:
            await self.app(scope, receive, observe_response)
        finally:
            await run_in_threadpool(
                append_usage_record,
                hour=hour,
                route=_route_label(scope),
                status=status,
                duration_seconds=time.perf_counter() - started,
            )


def _route_label(scope: Scope) -> str:
    """Return one request's fixed route label from its path.

    Exactly the four shell paths and the two discovery documents report themselves. Any path under
    the documentation page prefix reports one fixed label, so no page id is ever part of the label.
    The fourteen fixed API paths and the two feedback API paths report themselves. The mounted asset
    directory reports one fixed label for a served file and a missing one alike. Every other path
    reports the unmatched label, so no requested path, asset name or query is ever part of the
    label.
    """
    path = scope["path"]
    if path in SHELL_ROUTES or path in DISCOVERY_ROUTES:
        return path
    if path.startswith(DOCS_PAGE_ROUTE_PREFIX):
        return _DOCS_PAGE_ROUTE
    if route_of(path) is not None or path in _FEEDBACK_ROUTES:
        return path
    if path == _ASSET_ROUTE or path.startswith(f"{_ASSET_ROUTE}/"):
        return _ASSET_ROUTE
    return _UNMATCHED_ROUTE
