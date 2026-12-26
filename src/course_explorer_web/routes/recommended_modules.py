"""POST adapter for the recommended-modules command."""

from fastapi import APIRouter, HTTPException, Response

from course_explorer.next_courses.service import DiscoveryBasis
from course_explorer.recommendations import module_commands
from course_explorer.search.lookup import DisplayLanguage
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


class RecommendedModulesRequest(BoundedRequest):
    """Recommended-modules command inputs, with JSON arrays represented as tuples."""

    _course_list_fields = ("selected_courses", "completed_courses", "custom_courses")

    selected_courses: tuple[str, ...] = ()
    completed_courses: tuple[str, ...] = ()
    custom_courses: tuple[str, ...] = ()
    basis: DiscoveryBasis = DiscoveryBasis.COMPLETED
    display_language: DisplayLanguage
    active_only: bool = ACTIVE_ONLY_DEFAULT


@router.post("/api/recommended-modules")
def recommended_modules(request: RecommendedModulesRequest) -> Response:
    """Refuse a site without embedding features. Return the command's serialized report."""
    bundle = preloaded_serving_settings()
    if not bundle.web.embeddings_enabled:
        raise HTTPException(status_code=403, detail="Feature disabled")
    serving = bundle.dataset
    cache = serving_caches(serving)
    embeddings = cache.artifacts.embedding_reads()
    report = module_commands.run_recommended_modules_command(
        **request.model_dump(),
        search_settings=bundle.search,
        shared_store=embeddings.shared_store,
        projection=preloaded_lookup_projection(),
        inactive_only_versions=cache.module_reads.inactive_only_versions,
        build_year_rows=cache.module_reads.build_year_rows,
    )
    return dataset_report_response(report, DatasetEnvelope(dataset_identity=serving.identity))
