"""Fixed built-frontend document, discovery and asset response boundary tests."""

import gzip
from pathlib import Path
from xml.etree import ElementTree

import pytest
from fastapi.testclient import TestClient
from starlette.middleware.gzip import GZipMiddleware

from course_explorer_web.app import create_app
from tests.web.conftest import refresh_serving_settings


def test_frontend_serves_documents_and_assets_with_cache_headers_and_precompressed_variants(
    tmp_path: Path,
) -> None:
    """Serve each document and the assets with their cache headers and precompressed variants."""
    dist = tmp_path / "dist"
    assets = dist / "assets"
    assets.mkdir(parents=True)
    (dist / "documents" / "docs").mkdir(parents=True)
    home = "<main>built home</main>" + "".join(f"<p>row {index}</p>" for index in range(80))
    documents = {
        "index.html": home,
        "documents/docs/home.html": "<main>built docs</main>",
        "documents/feedback.html": "<main>built feedback</main>",
        "documents/scan.html": "<main>built scan</main>",
    }
    for relative, body in documents.items():
        (dist / relative).write_text(body)
    (dist / "pages.json").write_text('{"pages": ["home"]}')
    script = "console.log('built asset')"
    (assets / "app.js").write_text(script)
    (assets / "app.js.gz").write_bytes(gzip.compress(script.encode()))
    (assets / "app.js.br").write_bytes(b"brotli-variant")
    application = create_app(frontend_directory=dist)
    client = TestClient(application)

    for path, relative in (
        ("/", "index.html"),
        ("/docs", "documents/docs/home.html"),
        ("/feedback", "documents/feedback.html"),
        ("/scan", "documents/scan.html"),
    ):
        response = client.get(path)
        assert response.status_code == 200
        assert response.text == documents[relative]
        assert response.headers["cache-control"] == "no-cache"
    asset = client.get("/assets/app.js", headers={"Accept-Encoding": "identity"})
    assert asset.status_code == 200
    assert asset.text == script
    assert asset.headers["cache-control"] == "public, max-age=31536000, immutable"
    assert "content-encoding" not in asset.headers
    assert client.get("/api/not-a-feature").status_code == 404
    assert client.get("/src/course_explorer_web/app.py").status_code == 404
    assert client.get("/unknown/path").status_code == 404

    # A precompressed gzip variant answers a request that admits gzip, and the decoded body stays
    # byte-identical to the built file.
    encoded = client.get("/assets/app.js", headers={"Accept-Encoding": "gzip"})
    assert encoded.status_code == 200
    assert encoded.headers["content-encoding"] == "gzip"
    assert encoded.headers["vary"] == "Accept-Encoding"
    assert encoded.content.decode("utf-8") == script
    with client.stream("GET", "/assets/app.js", headers={"Accept-Encoding": "br"}) as brotli:
        assert brotli.status_code == 200
        assert brotli.headers["content-encoding"] == "br"
        # The encoded variant keeps the plain file's content type.
        assert brotli.headers["content-type"] == asset.headers["content-type"]

    # The built home document crosses the gzip threshold: the serving boundary compresses it and
    # the decoded body stays byte-identical to the built file.
    compressed = client.get("/", headers={"Accept-Encoding": "gzip"})
    assert compressed.status_code == 200
    assert compressed.headers["content-encoding"] == "gzip"
    assert compressed.content.decode("utf-8") == home

    # The installed compression layer carries the configured level and threshold.
    installed = [
        middleware for middleware in application.user_middleware if middleware.cls is GZipMiddleware
    ]
    assert len(installed) == 1
    assert installed[0].kwargs == {"minimum_size": 500, "compresslevel": 6}


def test_frontend_serves_every_page_document_head_robots_and_sitemap(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    """Serve each page document with its HEAD answer, robots.txt and the sitemap."""
    monkeypatch.setenv("WEB_APP_URL", "https://example.test/")
    refresh_serving_settings(preload=False)
    dist = tmp_path / "dist"
    (dist / "documents" / "docs").mkdir(parents=True)
    (dist / "index.html").write_text("<main>built home</main>")
    (dist / "documents" / "docs" / "home.html").write_text("<main>built docs</main>")
    (dist / "documents" / "docs" / "guide-search.html").write_text(
        "<main>built search guide</main>"
    )
    (dist / "documents" / "feedback.html").write_text("<main>built feedback</main>")
    (dist / "documents" / "scan.html").write_text("<main>built scan</main>")
    (dist / "pages.json").write_text('{"pages": ["home", "guide-search"]}')
    client = TestClient(create_app(frontend_directory=dist))

    for path, body in (
        ("/", "<main>built home</main>"),
        ("/docs", "<main>built docs</main>"),
        ("/docs/guide-search", "<main>built search guide</main>"),
        ("/feedback", "<main>built feedback</main>"),
        ("/scan", "<main>built scan</main>"),
    ):
        response = client.get(path)
        assert response.status_code == 200
        assert response.text == body
        assert response.headers["cache-control"] == "no-cache"
        head = client.head(path)
        assert head.status_code == 200
        assert head.content == b""
        assert head.headers["cache-control"] == "no-cache"
        assert head.headers["content-type"] == response.headers["content-type"]
        assert head.headers["content-length"] == response.headers["content-length"]

    for path in ("/docs/not-a-page", "/docs/..%2Fconfig", "/docs/Home", "/docs/home"):
        assert client.get(path).status_code == 404

    robots = client.get("/robots.txt")
    assert robots.status_code == 200
    assert robots.headers["content-type"].startswith("text/plain")
    assert "User-agent: *" in robots.text
    assert "Allow: /" in robots.text
    assert "Sitemap: https://example.test/sitemap.xml" in robots.text

    sitemap = client.get("/sitemap.xml")
    assert sitemap.status_code == 200
    assert sitemap.headers["content-type"].startswith("application/xml")
    document = ElementTree.fromstring(sitemap.content)
    locations = [
        node.text for node in document.iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")
    ]
    assert locations == [
        "https://example.test/",
        "https://example.test/docs",
        "https://example.test/docs/guide-search",
    ]
    assert "feedback" not in sitemap.text
    assert "scan" not in sitemap.text

    for path in ("/robots.txt", "/sitemap.xml"):
        head = client.head(path)
        assert head.status_code == 200
        assert head.content == b""
