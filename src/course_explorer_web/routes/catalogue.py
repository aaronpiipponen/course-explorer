"""POST adapters for the official catalogue, its filter options and the plan-link key set."""

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, ConfigDict

from course_explorer.search.lookup_commands import CatalogueFilterOptions
from course_explorer_web.accept_encoding import accepts_encoding
from course_explorer_web.serving_cache import preloaded_serving_settings, serving_caches

router = APIRouter()


class CatalogueRequest(BaseModel):
    """The closed empty catalogue request."""

    model_config = ConfigDict(extra="forbid")


class CatalogueFiltersReport(BaseModel):
    """The small catalogue report Search needs for its filter controls."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    filter_options: CatalogueFilterOptions


class PlanKeysReport(BaseModel):
    """The sorted five-byte plan-link keys of the served catalogue."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    keys: str


def _response(request: Request, plain: bytes, compressed: bytes) -> Response:
    """Return one preloaded artifact in the client's accepted encoding."""
    if accepts_encoding(request.headers.get("accept-encoding", ""), "gzip"):
        return Response(
            content=compressed,
            media_type="application/json",
            headers={"Content-Encoding": "gzip", "Vary": "Accept-Encoding"},
        )
    return Response(content=plain, media_type="application/json")


@router.post("/api/catalogue")
def catalogue(request: Request, body: CatalogueRequest) -> Response:
    """Return the official catalogue from the current serving artifact build.

    A gzip-capable client receives the compressed artifact body with its encoding header. An
    identity client receives the plain body. The serving identity is appended to either body.
    """
    bundle = preloaded_serving_settings()
    cache = serving_caches(bundle.dataset)
    return _response(request, cache.catalogue_body, cache.catalogue_gzip)


@router.post("/api/catalogue/filters")
def catalogue_filters(request: Request, body: CatalogueRequest) -> Response:
    """Return the small filter-options report without the course or module rows."""
    bundle = preloaded_serving_settings()
    cache = serving_caches(bundle.dataset)
    return _response(request, cache.catalogue_filters_body, cache.catalogue_filters_gzip)


@router.post("/api/plan-keys")
def plan_keys(request: Request, body: CatalogueRequest) -> Response:
    """Return the sorted plan-link keys without the catalogue rows."""
    bundle = preloaded_serving_settings()
    cache = serving_caches(bundle.dataset)
    return _response(request, cache.plan_keys_body, cache.plan_keys_gzip)
