"""POST adapter for the read-only prerequisite graph command."""

from typing import Literal

from fastapi import APIRouter, HTTPException, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from course_explorer.prerequisite import commands
from course_explorer.prerequisite.graph import PrerequisiteCompileLimitError
from course_explorer_web.reports import PrerequisiteEnvelope, dataset_report_response
from course_explorer_web.routes.prerequisite_inputs import PrerequisiteGraphRequest
from course_explorer_web.serving import MEASURE_GRAPH_HEADER
from course_explorer_web.serving_cache import (
    preloaded_lookup_projection,
    preloaded_serving_settings,
    serving_caches,
)

router = APIRouter()


class PrerequisiteGraphRefusal(BaseModel):
    """Typed refusal answer for a prerequisite graph that exceeds the compiled piece limit."""

    detail: str = "Prerequisite graph too large"
    reason: Literal["graph_too_large"] = "graph_too_large"


@router.post("/api/prerequisites")
def prerequisites(request: PrerequisiteGraphRequest) -> Response:
    """Forward the structural graph inputs under this site's drawing, compile and inference policy.

    The graph read is refused with ``403`` when the site's prerequisites switch is off. A graph
    whose compiled piece count is above the configured compile limit is refused with ``422`` and
    the typed ``graph_too_large`` reason, measured under the same root spellings as a report.
    """
    bundle = preloaded_serving_settings()
    settings = bundle.web
    if not settings.prerequisites_enabled:
        raise HTTPException(status_code=403, detail="Feature disabled")
    serving = bundle.dataset
    cache = serving_caches(serving)
    values = request.model_dump()
    values["include_inferred"] = request.include_inferred and settings.inference_enabled
    try:
        report = commands.run_prerequisite_command(
            **values,
            max_drawing_elements=settings.prerequisite_graph_max_elements,
            max_compiled_pieces=settings.prerequisite_graph_max_compiled_pieces,
            database_settings=serving.settings,
            projection=preloaded_lookup_projection(),
            session_factory=cache.database.factory(),
        )
    except PrerequisiteCompileLimitError as error:
        response = JSONResponse(
            status_code=422,
            content=PrerequisiteGraphRefusal().model_dump(),
        )
        if request.target_code in _compile_refusal_identifiers(error.target_group_id):
            response.headers[MEASURE_GRAPH_HEADER] = "1"
        return response
    response = dataset_report_response(
        report,
        PrerequisiteEnvelope(
            dataset_identity=serving.identity,
            max_compact_nodes=bundle.search.prerequisite_path_max_compact_nodes,
            assumed_course_credits=str(bundle.search.assumed_course_credits),
        ),
    )
    if request.target_code in _root_identifiers(report):
        response.headers[MEASURE_GRAPH_HEADER] = "1"
    return response


def _compile_refusal_identifiers(target_group_id: str) -> frozenset[str]:
    """Return the refused root's canonical id and its exact official code when represented."""
    projection = preloaded_lookup_projection()
    summary = projection.by_group_id.get(target_group_id)
    if summary is None:
        return frozenset({target_group_id})
    return frozenset({target_group_id, summary.summary.code})


def _root_identifiers(report: commands.PrerequisiteGraphReport) -> frozenset[str]:
    """Return the root's canonical id and its exact official code, the measured target spellings.

    The admission cache is keyed by the request's target string, so measuring only these two exact
    spellings bounds it to two entries per course and flag combination.
    """
    root_id = report.solver.root_group_id
    codes = {course.code for course in report.solver.courses if course.group_id == root_id}
    return frozenset({root_id, *codes})
