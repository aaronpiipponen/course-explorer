/** buildWiki allowlist, link identity and sanitized-output contracts. */
import assert from "node:assert/strict";
import {
  mkdtemp,
  mkdir,
  readFile,
  rm,
  stat,
  utimes,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { buildWiki } from "./build.mjs";
import { writeDocuments } from "./documents.mjs";

async function selectedTree(t, { files, config }) {
  const root = await mkdtemp(join(tmpdir(), "wiki-build-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "config"), { recursive: true });
  await writeFile(join(root, "config/wiki.json"), JSON.stringify(config));
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
  return root;
}

function config() {
  return {
    repositoryUrl: "https://github.com/owner/repo",
    repositoryRef: "main",
    home: { id: "home", path: "docs/guide/home.md", nav: "Home" },
    sections: [
      {
        title: "Guides",
        description: "Selected guides.",
        page: {
          id: "page",
          path: "docs/guide/page.md",
          nav: "Guide",
          children: [],
        },
      },
    ],
    popular: ["page"],
  };
}

test("publishes only config-listed documents in navigation order", async (t) => {
  const root = await selectedTree(t, {
    config: config(),
    files: {
      "docs/guide/home.md": "# Home\n\nWelcome.",
      "docs/guide/page.md":
        "# Page\n\nListed text.\n\n> [!IMPORTANT]\n> Alert text.",
      "docs/guide/unlisted.md": "# Unlisted\n\nUnlisted text.",
    },
  });
  const { registry } = await buildWiki({ repoRoot: root });
  assert.deepEqual(Object.keys(registry.pages), ["home", "page"]);
  assert.deepEqual(registry.order, ["page"]);
  assert.equal(registry.pages.page.nav, "Guide");
  assert.equal(registry.pages.home.summary, "Welcome.");
  assert.equal(registry.pages.page.text.includes("Listed text."), true);
  assert.equal(registry.pages.page.text.includes("Unlisted text"), false);
  // The alert's marker is a label word in the search text, and no marker syntax survives.
  assert.equal(
    registry.pages.page.text.includes("IMPORTANT Alert text."),
    true,
  );
  assert.equal(registry.pages.page.text.includes("[!"), false);

  const missing = config();
  missing.sections[0].page.path = "docs/guide/absent.md";
  const missingRoot = await selectedTree(t, {
    config: missing,
    files: { "docs/guide/home.md": "# Home\n\nWelcome." },
  });
  await assert.rejects(
    () => buildWiki({ repoRoot: missingRoot }),
    /missing source docs\/guide\/absent\.md/u,
  );

  const outside = config();
  outside.home.path = "README.md";
  const outsideRoot = await selectedTree(t, {
    config: outside,
    files: {
      "README.md": "# Root\n\nNot a wiki source.",
      "docs/guide/page.md": "# Page\n\nListed text.",
    },
  });
  await assert.rejects(
    () => buildWiki({ repoRoot: outsideRoot }),
    /source must be inside docs\//u,
  );
});

test("builds an empty Home from a plain directory using source metadata", async (t) => {
  const root = await selectedTree(t, {
    config: {
      repositoryUrl: "https://github.com/owner/repo",
      repositoryRef: "main",
      home: { id: "home", path: "docs/placeholder.md", nav: "Home" },
      sections: [],
      popular: [],
    },
    files: { "docs/placeholder.md": "" },
  });
  const stamp = new Date(Date.UTC(2026, 3, 5, 12, 30));
  await utimes(join(root, "docs/placeholder.md"), stamp, stamp);
  await assert.rejects(() => stat(join(root, ".git")));

  const { registry } = await buildWiki({ repoRoot: root });
  assert.deepEqual(Object.keys(registry.pages), ["home"]);
  assert.deepEqual(registry.sections, []);
  assert.deepEqual(registry.order, []);
  assert.deepEqual(registry.popular, []);
  assert.equal(registry.pages.home.updated, "2026-04-05");
  assert.equal(registry.pages.home.text, "");
  assert.equal(registry.pages.home.html, "");
});

test("preserves Markdown cross-page and heading destinations", async (t) => {
  const settings = config();
  settings.sections[0].page.path = "docs/guide/first.md";
  settings.sections[0].page.children = [
    { id: "second", path: "docs/guide/second.md", nav: "Second", children: [] },
  ];
  const root = await selectedTree(t, {
    config: settings,
    files: {
      "docs/guide/home.md": "# Home\n\nWelcome.",
      "docs/guide/first.md":
        "# First\n\nFirst summary.\n\n[Second](second.md#two) and [source](unlisted.md#part). [Referenced second][second]. [Referenced source][source]. [Same-page](#two).\n\n[second]: second.md#two\n[source]: unlisted.md#part\n\n## Déjà Vu\n\n## Déjà Vu\n\n## Two\n",
      "docs/guide/second.md": "# Second\n\nSecond summary.\n\n## Two\n",
      "docs/guide/unlisted.md": "# Unlisted\n\nSource.",
    },
  });
  const { registry } = await buildWiki({ repoRoot: root });
  const first = registry.pages.page;
  assert.match(first.html, /href="\/docs\/second#two"/u);
  assert.match(first.html, /href="\/docs\/page#two"/u);
  assert.match(
    first.html,
    /href="https:\/\/github\.com\/owner\/repo\/blob\/main\/docs\/guide\/unlisted\.md#part" target="_blank" rel="noopener noreferrer"/u,
  );
  assert.deepEqual(
    first.headings.slice(0, 2).map(({ id }) => id),
    ["déjà-vu", "déjà-vu-1"],
  );
});

test("does not turn Markdown into executable HTML", async (t) => {
  const root = await selectedTree(t, {
    config: config(),
    files: {
      "docs/guide/home.md": "# Home\n\nWelcome.",
      "docs/guide/page.md":
        '# Page\n\nSummary.\n\n<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">\n\n[bad](javascript:alert%281%29) and [good](https://example.com).',
    },
  });
  const { registry } = await buildWiki({ repoRoot: root });
  const html = registry.pages.page.html;
  assert.doesNotMatch(html, /<script|onerror|javascript:/iu);
});

test("supports three-level navigation and rejects deeper nesting", async (t) => {
  const settings = config();
  settings.sections[0].page.children = [
    {
      id: "child",
      path: "docs/guide/child.md",
      nav: "Child",
      children: [
        {
          id: "grandchild",
          path: "docs/guide/grandchild.md",
          nav: "Grandchild",
          children: [],
        },
      ],
    },
  ];
  const root = await selectedTree(t, {
    config: settings,
    files: {
      "docs/guide/home.md": "# Home\n\nWelcome.",
      "docs/guide/page.md": "# Page\n\nTop.",
      "docs/guide/child.md": "# Child\n\nMiddle.",
      "docs/guide/grandchild.md": "# Grandchild\n\nDeep.",
    },
  });
  const { registry } = await buildWiki({ repoRoot: root });
  assert.deepEqual(registry.order, ["page", "child", "grandchild"]);
  assert.deepEqual(registry.pages.page.children, ["child"]);
  assert.deepEqual(registry.pages.child.children, ["grandchild"]);
  assert.equal(registry.pages.grandchild.parent, "child");
  assert.equal(registry.pages.grandchild.section, "Guides");
  assert.equal(registry.pages.grandchild.text.includes("Deep."), true);

  const deep = config();
  deep.sections[0].page.children = [
    {
      id: "child",
      path: "docs/guide/child.md",
      nav: "Child",
      children: [
        {
          id: "grandchild",
          path: "docs/guide/grandchild.md",
          nav: "Grandchild",
          children: [
            {
              id: "great",
              path: "docs/guide/great.md",
              nav: "Great",
              children: [],
            },
          ],
        },
      ],
    },
  ];
  const deepRoot = await selectedTree(t, {
    config: deep,
    files: {
      "docs/guide/home.md": "# Home\n\nWelcome.",
      "docs/guide/page.md": "# Page\n\nTop.",
    },
  });
  await assert.rejects(
    () => buildWiki({ repoRoot: deepRoot }),
    /nested deeper than 3/u,
  );
});

test("resolves root-relative links and images from nested pages", async (t) => {
  const settings = config();
  settings.sections[0].page.path = "docs/guide/a/b/first.md";
  settings.sections[0].page.children = [
    { id: "second", path: "docs/guide/second.md", nav: "Second", children: [] },
  ];
  const root = await selectedTree(t, {
    config: settings,
    files: {
      "docs/guide/home.md": "# Home\n\nWelcome.",
      "docs/guide/a/b/first.md":
        "# First\n\nSummary.\n\n[Second](/docs/guide/second.md#two), [Source](/docs/guide/unlisted.md#part), [Folder](/docs/guide/), [Config](/config/wiki.json), [Same page](#local).\n\n![Flow diagram](/docs/diagrams/flow.svg)\n\n## Local\n",
      "docs/guide/second.md": "# Second\n\nSecond summary.\n\n## Two\n",
      "docs/guide/unlisted.md": "# Unlisted\n\nSource.",
      "docs/diagrams/flow.svg": '<svg xmlns="http://www.w3.org/2000/svg"/>',
    },
  });
  const { registry, assets } = await buildWiki({ repoRoot: root });
  const html = registry.pages.page.html;
  assert.match(html, /href="\/docs\/second#two"/u);
  assert.match(
    html,
    /href="https:\/\/github\.com\/owner\/repo\/blob\/main\/docs\/guide\/unlisted\.md#part" target="_blank"/u,
  );
  assert.match(
    html,
    /href="https:\/\/github\.com\/owner\/repo\/tree\/main\/docs\/guide\/" target="_blank"/u,
  );
  assert.match(
    html,
    /href="https:\/\/github\.com\/owner\/repo\/blob\/main\/config\/wiki\.json" target="_blank"/u,
  );
  assert.match(html, /href="\/docs\/page#local"/u);
  assert.equal(Object.values(assets).length, 1);
  assert.match(Object.values(assets)[0], /docs[\\/]diagrams[\\/]flow\.svg$/u);
  assert.match(html, /__WIKI_ASSET_0__/u);
});

test("fails on a missing root-relative image", async (t) => {
  const root = await selectedTree(t, {
    config: config(),
    files: {
      "docs/guide/home.md": "# Home\n\nWelcome.",
      "docs/guide/page.md":
        "# Page\n\nSummary.\n\n![Missing](/docs/screenshots/absent.png)\n",
    },
  });
  await assert.rejects(
    () => buildWiki({ repoRoot: root }),
    /missing source docs\/screenshots\/absent\.png/u,
  );
});

test("leaves external and protocol-relative destinations unchanged", async (t) => {
  const root = await selectedTree(t, {
    config: config(),
    files: {
      "docs/guide/home.md": "# Home\n\nWelcome.",
      "docs/guide/page.md":
        "# Page\n\nSummary.\n\n[a](https://example.com/x), [b](mailto:a@example.com), [c](//example.com/x).\n",
    },
  });
  const { registry } = await buildWiki({ repoRoot: root });
  const html = registry.pages.page.html;
  assert.match(html, /href="https:\/\/example\.com\/x"/u);
  assert.match(html, /href="mailto:a@example\.com"/u);
  assert.match(html, /href="\/\/example\.com\/x"/u);
});

test("writes one head-complete document per page with its article text and a page list", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "wiki-documents-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dist = join(root, "dist");
  await mkdir(dist, { recursive: true });
  await writeFile(
    join(dist, "index.html"),
    '<!doctype html><html lang="en"><head><title>course-explorer</title></head><body><div id="root"></div></body></html>',
  );
  const registry = {
    repositoryUrl: "https://github.com/owner/repo",
    pages: {
      home: {
        id: "home",
        titleId: "home-title",
        parent: null,
        section: null,
        headings: [],
        updated: "2026-01-02",
        readingMinutes: 1,
        title: "Documentation",
        nav: "Home",
        summary: "The home sentence.",
        html: "<p>Home body.</p>",
        children: [],
      },
      guide: {
        id: "guide",
        titleId: "guide-title",
        parent: null,
        section: "Guides",
        headings: [{ id: "first", title: "First part" }],
        updated: "2026-01-02",
        readingMinutes: 1,
        title: "Guide",
        nav: "Guides",
        summary: "One guide summary.",
        html: "<p>Guide body.</p>",
        children: ["child"],
      },
      child: {
        id: "child",
        titleId: "child-title",
        parent: "guide",
        section: "Guides",
        headings: [],
        updated: "2026-01-02",
        readingMinutes: 1,
        title: "Child",
        nav: "Child",
        summary: "A child summary.",
        html: "<p>Child body.</p>",
        children: [],
      },
    },
    sections: [{ title: "Guides", description: "Guides.", page: "guide" }],
    order: ["guide", "child"],
    popular: [],
  };
  await writeDocuments({
    distDirectory: dist,
    registry,
    repositoryUrl: registry.repositoryUrl,
  });

  const home = await readFile(join(dist, "index.html"), "utf8");
  assert.match(home, /<h1>course-explorer<\/h1>/u);
  assert.match(home, /The home sentence\./u);
  assert.match(home, /<a href="\/docs\/guide">Guides<\/a>/u);
  assert.match(home, /<link rel="canonical" href="\/">/u);
  assert.match(home, /application\/ld\+json/u);
  assert.doesNotMatch(home, /noindex/u);

  const guide = await readFile(
    join(dist, "documents", "docs", "guide.html"),
    "utf8",
  );
  assert.match(guide, /<title>Guide · course-explorer docs<\/title>/u);
  assert.match(
    guide,
    /<meta name="description" content="One guide summary\.">/u,
  );
  assert.match(guide, /<link rel="canonical" href="\/docs\/guide">/u);
  assert.match(guide, /<h1 id="guide-title">Guide<\/h1>/u);
  assert.match(guide, /Guide body\./u);
  // The document takes the layout classes of the interactive documentation, with the page's own
  // section open, its headings listed and a link to the next page.
  assert.match(guide, /<html lang="en" class="docs-active">/u);
  assert.match(guide, /<div class="docs-layout"><nav class="docs-nav"/u);
  assert.match(
    guide,
    /<div class="docs-subs open"><div><div><a data-depth="1" href="\/docs\/child">Child<\/a>/u,
  );
  assert.match(guide, /<a href="\/docs\/guide#first">First part<\/a>/u);
  assert.match(guide, /<a class="next" href="\/docs\/child">/u);
  assert.doesNotMatch(guide, /application\/ld\+json/u);

  const homePage = await readFile(
    join(dist, "documents", "docs", "home.html"),
    "utf8",
  );
  assert.match(homePage, /<title>Docs · course-explorer<\/title>/u);

  for (const name of ["feedback", "scan"]) {
    const document = await readFile(
      join(dist, "documents", `${name}.html`),
      "utf8",
    );
    assert.match(document, /<meta name="robots" content="noindex">/u);
    assert.match(document, /<meta name="description"/u);
    assert.match(document, /<div id="root"><\/div>/u);
  }

  assert.deepEqual(
    JSON.parse(await readFile(join(dist, "pages.json"), "utf8")),
    { pages: ["home", "guide", "child"] },
  );
});
