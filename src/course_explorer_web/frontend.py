"""Serve the built web application's documents, discovery files and compiled assets."""

import json
import os
from collections.abc import Awaitable, Callable
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.datastructures import Headers
from starlette.requests import Request
from starlette.responses import Response
from starlette.types import Scope

from course_explorer_web.accept_encoding import accepts_encoding
from course_explorer_web.serving import (
    DISCOVERY_ROUTES,
    DOCS_PAGE_ROUTE_PREFIX,
    SHELL_DOCUMENTS,
)
from course_explorer_web.serving_cache import preloaded_serving_settings

_IMMUTABLE = "public, max-age=31536000, immutable"
_NO_CACHE = {"Cache-Control": "no-cache"}
_DOCUMENTS = Path("documents")
_BUILD_GUIDANCE = "run `npm --prefix web run build` to build the web documents"


class ImmutableAssetFiles(StaticFiles):
    """Serve a hashed build asset with immutable caching and its precompressed variant.

    A file beside the asset with a ``.br`` or ``.gz`` suffix is returned when the request admits
    that encoding, with the asset's content type and ``Vary: Accept-Encoding``. A request that
    admits neither coding receives the plain file.
    """

    def file_response(
        self,
        full_path: str | Path,
        stat_result: os.stat_result,
        scope: Scope,
        status_code: int = 200,
    ) -> Response:
        """Return the asset response with immutable caching and its precompressed variant."""
        response = super().file_response(full_path, stat_result, scope, status_code)
        response.headers["Cache-Control"] = _IMMUTABLE
        if response.status_code != 200:
            return response
        accepted = Headers(scope=scope).get("accept-encoding", "")
        for suffix, encoding in ((".br", "br"), (".gz", "gzip")):
            variant = Path(f"{full_path}{suffix}")
            if not accepts_encoding(accepted, encoding) or not variant.is_file():
                continue
            encoded = FileResponse(variant, status_code=status_code, media_type=response.media_type)
            encoded.headers["Content-Encoding"] = encoding
            encoded.headers["Vary"] = "Accept-Encoding"
            encoded.headers["Cache-Control"] = _IMMUTABLE
            return encoded
        return response


class Documents:
    """The built page manifest, read on the first request that needs it and kept for the process.

    The build writes one document per documentation page and the page list it serves. A missing or
    invalid manifest raises with the build guidance, so a worker without a web build fails instead
    of serving a page document that names no pages.
    """

    def __init__(self, dist_directory: Path) -> None:
        self._path = dist_directory / "pages.json"
        self._pages: tuple[str, ...] | None = None
        self._page_ids: frozenset[str] = frozenset()

    def pages(self) -> tuple[str, ...]:
        """Return the documentation page ids in reading order, home first."""
        if self._pages is None:
            try:
                manifest = json.loads(self._path.read_text(encoding="utf-8"))
                pages = manifest["pages"]
                if not isinstance(pages, list) or not all(isinstance(page, str) for page in pages):
                    raise TypeError("pages must be a list of page ids")
            except (OSError, ValueError, KeyError, TypeError) as error:
                raise RuntimeError(f"{_BUILD_GUIDANCE}: {self._path}") from error
            self._pages = tuple(pages)
            self._page_ids = frozenset(pages)
        return self._pages

    def holds(self, page_id: str) -> bool:
        """Return whether the manifest lists one documentation page id."""
        self.pages()
        return page_id in self._page_ids


def _document(dist_directory: Path, relative: Path) -> FileResponse:
    return FileResponse(
        dist_directory / relative,
        media_type="text/html",
        headers=_NO_CACHE,
    )


def _page_address(page_id: str) -> str:
    return "/docs" if page_id == "home" else f"/docs/{page_id}"


def register_frontend(application: FastAPI, *, dist_directory: Path) -> None:
    """Register the documents, the two discovery files and the build's sole asset directory.

    The home document, the documentation index, every documentation page, the feedback page and the
    scanner page serve their own built file with ``Cache-Control: no-cache``, so a rebuilt build
    reaches a browser. An unknown documentation page reaches the application's ordinary 404 rather
    than a document or a shell fallback. The sitemap and ``robots.txt`` derive the site's address
    and the page list from the served settings and the build's manifest. The asset directory is the
    only mounted path and carries immutable caching.
    """

    documents = Documents(dist_directory)

    def shell_document(relative: str) -> Callable[[Request], Awaitable[FileResponse]]:
        async def document(_request: Request) -> FileResponse:
            return _document(dist_directory, Path(relative))

        return document

    async def page_document(page_id: str) -> FileResponse:
        if page_id == "home" or not documents.holds(page_id):
            raise HTTPException(status_code=404)
        return _document(dist_directory, _DOCUMENTS / "docs" / f"{page_id}.html")

    async def robots_document(_request: Request) -> Response:
        origin = preloaded_serving_settings().web.web_app_origin
        body = f"User-agent: *\nAllow: /\nSitemap: {origin}/sitemap.xml\n"
        return Response(body, media_type="text/plain")

    async def sitemap_document(_request: Request) -> Response:
        origin = preloaded_serving_settings().web.web_app_origin
        locations = [f"{origin}/"]
        locations.extend(f"{origin}{_page_address(page)}" for page in documents.pages())
        entries = "".join(f"<url><loc>{location}</loc></url>" for location in locations)
        body = (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
            f"{entries}</urlset>"
        )
        return Response(body, media_type="application/xml")

    for path, relative in SHELL_DOCUMENTS.items():
        application.add_api_route(
            path, shell_document(relative), methods=["GET", "HEAD"], include_in_schema=False
        )
    application.add_api_route(
        f"{DOCS_PAGE_ROUTE_PREFIX}{{page_id}}",
        page_document,
        methods=["GET", "HEAD"],
        include_in_schema=False,
    )
    for path, endpoint in zip(DISCOVERY_ROUTES, (robots_document, sitemap_document), strict=True):
        application.add_api_route(path, endpoint, methods=["GET", "HEAD"], include_in_schema=False)
    application.mount(
        "/assets",
        ImmutableAssetFiles(directory=dist_directory / "assets", check_dir=False),
        name="frontend-assets",
    )
