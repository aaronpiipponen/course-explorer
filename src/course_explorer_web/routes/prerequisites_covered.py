"""POST adapter for the Search tab's Prerequisites covered filter."""

from fastapi import APIRouter, HTTPException, Response

from course_explorer.next_courses.service import NextCourseMode
from course_explorer.prerequisite.commands import PrerequisiteCalculationBasis
from course_explorer.search import prerequisite_coverage
from course_explorer.serving_artifacts import DatasetEnvelope
from course_explorer_web.reports import dataset_report_response
from course_explorer_web.request_limits import BoundedRequest
from course_explorer_web.serving import ACTIVE_ONLY_DEFAULT
from course_explorer_web.serving_cache import (
    preloaded_lookup_projection,
    preloaded_serving_settings,
    serving_caches,
)

router = APIRouter()


class PrerequisitesCoveredRequest(BoundedRequest):
    """Coverage-filter inputs, with JSON arrays represented as tuples."""

    _course_list_fields = ("selected_courses", "completed_courses")

    selected_courses: tuple[str, ...] = ()
    completed_courses: tuple[str, ...] = ()
    basis: PrerequisiteCalculationBasis = PrerequisiteCalculationBasis.COMPLETED
    mode: NextCourseMode = NextCourseMode.ALL
    include_inferred: bool = False
    active_only: bool = ACTIVE_ONLY_DEFAULT


@router.post("/api/prerequisites-covered")
def prerequisites_covered(request: PrerequisitesCoveredRequest) -> Response:
    """Forward every supplied value under this site's inference policy. Return the report.

    The read is refused with ``403`` when the site's prerequisites switch is off. The inference
    switch bounds the requested inference flag, so the answer counts inferred data only when both
    are on. The coverage sets come from the serving process's one ``PrerequisiteCoverage`` owner,
    so a repeated read scans no catalogue.
    """
    bundle = preloaded_serving_settings()
    settings = bundle.web
    if not settings.prerequisites_enabled:
        raise HTTPException(status_code=403, detail="Feature disabled")
    serving = bundle.dataset
    cache = serving_caches(serving)
    values = request.model_dump()
    values["include_inferred"] = request.include_inferred and settings.inference_enabled
    report = prerequisite_coverage.run_prerequisites_covered_command(
        **values,
        coverage=cache.prerequisite_coverage,
        database_settings=serving.settings,
        report_cache=cache.next_course_reports,
        search_settings=bundle.search,
        projection=preloaded_lookup_projection(),
        session_factory=cache.database.factory(),
    )
    return dataset_report_response(report, DatasetEnvelope(dataset_identity=serving.identity))
