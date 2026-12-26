"""The front router: one loopback listener that admits each request and forwards it to one worker.

The router applies the anonymous cookie and the admission class of each request, and it enforces
the light and heavy limits, the heavy queue and placement and the load score meter. It owns the
transient rolling-hour allowance of the two fixed feedback paths, records each measured graph cost
and writes the one request record. It has one forwarding path with no retry and no fallback: a
worker connection failure raises and answers a server error. The supervisor replaces an exited
router or worker on its own socket.
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging
import time
from collections.abc import Callable
from dataclasses import dataclass

import httpx
from fastapi.responses import JSONResponse
from starlette.types import Receive, Scope, Send

from course_explorer.config import (
    AdmissionSettings,
    FeedbackIntakeSettings,
    load_admission_settings,
    load_feedback_intake_settings,
    load_web_settings,
)
from course_explorer_web.admission import host_cpu, policy
from course_explorer_web.admission.classify import AdmissionClass, Classification, classify
from course_explorer_web.admission.graph_cost import GraphCostCache, graph_cost_field
from course_explorer_web.admission.identity import cookie_send, identify, set_cookie_value
from course_explorer_web.admission.state import AdmissionRefused, AdmissionState
from course_explorer_web.dataset import ServingDataset, resolve_serving_dataset
from course_explorer_web.feedback_intake import (
    FEEDBACK_DEFINITION_PATH,
    FEEDBACK_SUBMISSION_PATH,
    FeedbackIntake,
)
from course_explorer_web.request_body import RequestRefused, read_body
from course_explorer_web.router.feedback import read_submission
from course_explorer_web.router.usage import UsageMiddleware
from course_explorer_web.router.workers import WorkerPool
from course_explorer_web.serving import MEASURE_GRAPH_HEADER, Route, route_of

logger = logging.getLogger(__name__)

_SAMPLE_SECONDS = 1.0
_HOP_BY_HOP_HEADERS = frozenset(
    {
        b"connection",
        b"keep-alive",
        b"proxy-authenticate",
        b"proxy-authorization",
        b"te",
        b"trailer",
        b"transfer-encoding",
        b"upgrade",
    }
)
_MEASURED_HEADER = MEASURE_GRAPH_HEADER.encode("latin-1")


@dataclass(frozen=True)
class _Admission:
    """One admitted request: its cookie identity, its heavy flag, its heavy ticket, its serving
    dataset, its graph-cost key and its response channel."""

    cookie: str
    heavy: bool
    ticket: str | None
    serving: ServingDataset | None
    field: str | None
    response_send: Send


class RouterApplication:
    """The pure ASGI front router over a fixed set of loopback worker addresses.

    ``state`` is the admission state after startup, and it stays ``None`` while admission is off.
    The application owns one sampler task and one HTTP client for its lifetime.
    """

    def __init__(
        self,
        *,
        workers: tuple[tuple[str, int], ...],
        settings: AdmissionSettings | None = None,
        client: httpx.AsyncClient | None = None,
        feedback_settings: FeedbackIntakeSettings | None = None,
        feedback_clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._workers = WorkerPool(workers)
        self._settings = settings
        self._client = client
        self._feedback_settings = feedback_settings
        self._feedback_clock = feedback_clock
        self._feedback_intake: FeedbackIntake | None = None
        self._sampler: asyncio.Task[None] | None = None
        self._usage = UsageMiddleware(self._handle_http)
        self._serving: ServingDataset | None = None
        self._graph_costs = GraphCostCache()
        self._request_body_limit = 0
        self.state: AdmissionState | None = None

    async def startup(self) -> None:
        """Load the policy, build the admission state and start the load sampler.

        Admission off reads no core count and starts no sampler. A host that reports no core count
        raises, so a site cannot admit requests against an unknown capacity. The feedback intake
        allowance is built independently of the admission switch, and startup opens no feedback
        database and reads no feedback definition.
        """
        settings = self._settings or load_admission_settings()
        self._settings = settings
        self._request_body_limit = load_web_settings().web_request_body_max_bytes
        self._serving = resolve_serving_dataset()
        self._feedback_settings = self._feedback_settings or load_feedback_intake_settings()
        self._feedback_intake = FeedbackIntake(self._feedback_settings, clock=self._feedback_clock)
        if settings.admission_enabled:
            self.state = AdmissionState(settings, host_cpu.core_count())
            self._sampler = asyncio.create_task(self._sample_loop())
        if self._client is None:
            # A worker's uvicorn expires an idle connection at five seconds while the pool would
            # hold one, so every forwarded request opens a fresh loopback connection and the router
            # never reuses one a worker has closed.
            self._client = httpx.AsyncClient(
                timeout=None, limits=httpx.Limits(max_keepalive_connections=0)
            )

    async def shutdown(self) -> None:
        """Stop the sampler and close the HTTP client."""
        if self._sampler is not None:
            self._sampler.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._sampler
            self._sampler = None
        if self._client is not None:
            await self._client.aclose()
            self._client = None

    async def sample_once(self) -> None:
        """Sample the host's busy CPU once, or treat an unreadable counter as unloaded.

        The sample adds one host CPU interval and refreshes the score position from the host CPU and
        the light and heavy activity in the window. An unreadable counter logs one content-free
        error and resets the meter to its unloaded state, so the next good sample stores zero
        instead of the outage and counts the activity already admitted. A sample or reset that opens
        more heavy slots wakes the queued heavy requests.
        """
        if self.state is None or self._settings is None:
            return
        before_slots = policy.heavy_slots(self.state.load_position, self._settings)
        try:
            busy = host_cpu.busy_cpu_seconds()
        except OSError:
            logger.error("the host CPU counter could not be read; treating the site as unloaded")
            self.state.reset_meter()
        else:
            self.state.sample(busy, int(time.time()))
        if policy.heavy_slots(self.state.load_position, self._settings) > before_slots:
            await self.state.notify_load_change()

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        """Serve one ASGI call: the lifespan, a refused websocket or one recorded HTTP request."""
        if scope["type"] == "lifespan":
            await self._lifespan(receive, send)
            return
        if scope["type"] == "websocket":
            await send({"type": "websocket.close", "code": 1008})
            return
        if scope["type"] != "http":
            return
        await self._usage(scope, receive, send)

    async def _lifespan(self, receive: Receive, send: Send) -> None:
        while True:
            message = await receive()
            if message["type"] == "lifespan.startup":
                try:
                    await self.startup()
                except Exception as error:
                    await send({"type": "lifespan.startup.failed", "message": str(error)})
                    return
                await send({"type": "lifespan.startup.complete"})
            elif message["type"] == "lifespan.shutdown":
                await self.shutdown()
                await send({"type": "lifespan.shutdown.complete"})
                return

    async def _sample_loop(self) -> None:
        """Sample once a second and drop idle unticketed identities."""
        while True:
            await asyncio.sleep(_SAMPLE_SECONDS)
            await self.sample_once()
            self.state.expire(int(time.time()))

    async def _handle_http(self, scope: Scope, receive: Receive, send: Send) -> None:
        """Serve one feedback path or read, admit and forward any other request to one worker."""
        if self._settings is None:
            raise RuntimeError("the front router is not started")
        if self._client is None:
            raise RuntimeError("the front router is not started")
        if scope["method"] == "GET" and scope["path"] == FEEDBACK_DEFINITION_PATH:
            await self._forward_definition(scope, send)
            return
        if scope["method"] == "POST" and scope["path"] == FEEDBACK_SUBMISSION_PATH:
            await self._forward_submission(scope, receive, send)
            return
        try:
            body = await read_body(receive, max_bytes=self._request_body_limit)
        except RequestRefused as refusal:
            await _body_refusal(refusal)(scope, receive, send)
            return
        admission = await self._admit(scope, receive, body, send)
        if admission is None:
            return
        await self._forward(scope, body, admission)

    async def _forward_definition(self, scope: Scope, send: Send) -> None:
        """Forward the definition read with an anonymous cookie and no feedback allowance."""
        settings = self._feedback_settings
        if settings is None:
            raise RuntimeError("the front router is not started")
        cookie = identify(scope)
        admission = _Admission(
            cookie=cookie,
            heavy=False,
            ticket=None,
            serving=None,
            field=None,
            response_send=cookie_send(
                send, set_cookie_value(cookie, self._settings.admission_cookie_max_age_seconds)
            ),
        )
        await self._forward(scope, b"", admission)

    async def _forward_submission(self, scope: Scope, receive: Receive, send: Send) -> None:
        """Read one admitted feedback submission and forward its body under its cookie channel."""
        settings = self._feedback_settings
        intake = self._feedback_intake
        if settings is None or intake is None:
            raise RuntimeError("the front router is not started")
        admitted = await read_submission(
            scope,
            receive,
            send,
            settings=settings,
            intake=intake,
            cookie_max_age_seconds=self._settings.admission_cookie_max_age_seconds,
        )
        if admitted is None:
            return
        cookie, body, response_send = admitted
        await self._forward(
            scope,
            body,
            _Admission(
                cookie=cookie,
                heavy=False,
                ticket=None,
                serving=None,
                field=None,
                response_send=response_send,
            ),
        )

    async def _admit(
        self, scope: Scope, receive: Receive, body: bytes, send: Send
    ) -> _Admission | None:
        """Take the request's ticket and graph cost, or send the fixed refusal and return ``None``.

        A refused request is answered through the cookie-wrapped channel, so the refusal carries the
        same identity headers as a served response.
        """
        settings = self._settings
        enabled = settings.admission_enabled
        cookie = ""
        response_send = send
        if enabled and scope["path"].startswith("/api/"):
            cookie = identify(scope)
            response_send = cookie_send(
                send, set_cookie_value(cookie, settings.admission_cookie_max_age_seconds)
            )
        classification: Classification | None = None
        serving: ServingDataset | None = None
        field: str | None = None
        route = route_of(scope["path"]) if scope["method"] == "POST" else None
        if enabled and route is not None:
            parsed = _request_body(body)
            if route is Route.PREREQUISITES:
                serving = self._serving
                field = graph_cost_field(parsed)
                classification = classify(
                    route,
                    parsed,
                    settings,
                    graph_cost=self._graph_costs.get(serving.identity, field),
                )
            else:
                classification = classify(route, parsed, settings)
        heavy = (
            classification is not None and classification.admission_class is AdmissionClass.HEAVY
        )
        ticket: str | None = None
        if classification is not None and classification.admission_class is not AdmissionClass.FREE:
            try:
                if heavy:
                    ticket = await self.state.admit_heavy(cookie, classification)
                else:
                    ticket = self.state.admit_light(cookie)
            except AdmissionRefused:
                await _too_much_traffic(settings)(scope, receive, response_send)
                return None
        return _Admission(cookie, heavy, ticket, serving, field, response_send)

    async def _forward(self, scope: Scope, body: bytes, admission: _Admission) -> None:
        """Forward one admitted request to one worker, record its graph cost and release its ticket.

        The handler has checked that the router is started, so the client is present. The admission
        state is present for an admission that carries a ticket or a graph cost.
        """
        try:
            address = self._workers.choose(heavy=admission.heavy)
            async with self._workers.occupy(address, heavy=admission.heavy):
                started = time.monotonic()
                response = await self._client.send(
                    _worker_request(address, scope, body), stream=True
                )
                try:
                    measured = (
                        admission.serving is not None
                        and admission.field is not None
                        and response.headers.get(MEASURE_GRAPH_HEADER) == "1"
                    )
                    await admission.response_send(
                        {
                            "type": "http.response.start",
                            "status": response.status_code,
                            "headers": _response_headers(response),
                        }
                    )
                    async for chunk in response.aiter_raw():
                        await admission.response_send(
                            {"type": "http.response.body", "body": chunk, "more_body": True}
                        )
                    await admission.response_send(
                        {"type": "http.response.body", "body": b"", "more_body": False}
                    )
                finally:
                    await response.aclose()
                if measured:
                    self._graph_costs.record(
                        admission.serving.identity,
                        admission.field,
                        time.monotonic() - started,
                    )
        finally:
            if admission.ticket is not None:
                if admission.heavy:
                    await self.state.release_heavy(admission.ticket)
                else:
                    self.state.release_light(admission.cookie, admission.ticket)


def create_router(
    *,
    workers: tuple[tuple[str, int], ...],
    settings: AdmissionSettings | None = None,
    client: httpx.AsyncClient | None = None,
    feedback_settings: FeedbackIntakeSettings | None = None,
    feedback_clock: Callable[[], float] = time.monotonic,
) -> RouterApplication:
    """Build the one front router over the given loopback worker addresses."""
    return RouterApplication(
        workers=workers,
        settings=settings,
        client=client,
        feedback_settings=feedback_settings,
        feedback_clock=feedback_clock,
    )


def _worker_request(address: tuple[str, int], scope: Scope, body: bytes) -> httpx.Request:
    """Build one buffered request for a worker from the router's scope."""
    host, port = address
    target = f"http://{host}:{port}{scope['raw_path'].decode('latin-1')}"
    query = scope["query_string"].decode("latin-1")
    if query:
        target = f"{target}?{query}"
    headers = [
        (name, value) for name, value in scope["headers"] if name.lower() not in _HOP_BY_HOP_HEADERS
    ]
    return httpx.Request(scope["method"], target, headers=headers, content=body)


def _response_headers(response: httpx.Response) -> list[tuple[bytes, bytes]]:
    """Return the worker's response headers without the hop-by-hop set or the graph marker."""
    return [
        (name, value)
        for name, value in response.headers.raw
        if name.lower() not in _HOP_BY_HOP_HEADERS and name.lower() != _MEASURED_HEADER
    ]


def _body_refusal(refusal: RequestRefused) -> JSONResponse:
    """Return the fixed refusal for an over-bound body or a disconnect inside a bounded read."""
    return JSONResponse({"detail": "Request body refused"}, status_code=refusal.status_code)


def _request_body(raw: bytes) -> dict[str, object]:
    """Return a JSON object body, or an empty mapping for any other payload.

    A non-object or unparseable body takes the route's request defaults, so an unparseable search
    body reads inactive courses and is charged heavy while the route's own validation answers it.
    """
    try:
        parsed = json.loads(raw)
    except UnicodeDecodeError, json.JSONDecodeError:
        return {}
    return parsed if isinstance(parsed, dict) else {}


def _too_much_traffic(settings: AdmissionSettings) -> JSONResponse:
    """Return the fixed refusal response with its retry delay."""
    return JSONResponse(
        {"detail": "Too much traffic"},
        status_code=429,
        headers={"Retry-After": str(settings.admission_retry_after_seconds)},
    )
