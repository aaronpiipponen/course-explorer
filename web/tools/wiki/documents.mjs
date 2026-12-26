/**
 * Write the documents a reader without JavaScript loads: the home document, one document per
 * documentation page, the two app shells from the built index template, and the page list.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { docsAddress, docsTitle } from "./address.mjs";

const TEMPLATE_HTML = '<html lang="en">';
const TEMPLATE_TITLE = "<title>course-explorer</title>";
const TEMPLATE_HEAD_END = "</head>";
const TEMPLATE_ROOT = '<div id="root"></div>';
const PRODUCT_NAME = "course-explorer";
const DESCRIPTION_LIMIT = 160;

const ESCAPES = new Map([
  ["&", "&amp;"],
  ["<", "&lt;"],
  [">", "&gt;"],
  ['"', "&quot;"],
  ["'", "&#39;"],
]);

function escapeHtml(value) {
  return value.replace(/[&<>"']/gu, (character) => ESCAPES.get(character));
}

function pageDescription(summary) {
  const text = summary.replace(/\s+/gu, " ").trim();
  if (text.length <= DESCRIPTION_LIMIT) return text;
  const cut = text.slice(0, DESCRIPTION_LIMIT);
  const lastSpace = cut.lastIndexOf(" ");
  return lastSpace > 0 ? cut.slice(0, lastSpace) : cut;
}

function head({ title, description, canonical, noindex, structuredData = "" }) {
  const tags = [
    `<meta name="description" content="${escapeHtml(description)}">`,
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    `<meta name="twitter:card" content="summary">`,
    `<meta name="twitter:title" content="${escapeHtml(title)}">`,
  ];
  if (noindex) tags.push(`<meta name="robots" content="noindex">`);
  if (structuredData) tags.push(structuredData);
  return tags.join("\n    ");
}

function structuredData(description) {
  const body = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: PRODUCT_NAME,
    description,
    applicationCategory: "EducationalApplication",
    operatingSystem: "Any",
  });
  return `<script type="application/ld+json">${body.replaceAll("<", "\\u003c")}</script>`;
}

function render(
  template,
  { title, description, canonical, noindex, structuredData: data, body },
) {
  return template
    .replace(TEMPLATE_TITLE, `<title>${escapeHtml(title)}</title>`)
    .replace(
      TEMPLATE_HEAD_END,
      `${head({ title, description, canonical, noindex, structuredData: data })}\n  ${TEMPLATE_HEAD_END}`,
    )
    .replace(TEMPLATE_ROOT, `<div id="root">${body}</div>`);
}

function homeDocument(template, registry, repositoryUrl) {
  const description = pageDescription(registry.pages.home.summary);
  const links = [
    ...registry.sections.map(
      ({ title, page }) =>
        `<li><a href="${docsAddress(page)}">${escapeHtml(title)}</a></li>`,
    ),
    `<li><a href="${escapeHtml(repositoryUrl)}">Repository</a></li>`,
  ];
  const body =
    `<main class="static-home">` +
    `<h1>${PRODUCT_NAME}</h1>` +
    `<p>${escapeHtml(registry.pages.home.summary)}</p>` +
    `<nav aria-label="Project links"><ul>${links.join("")}</ul></nav>` +
    `</main>`;
  return render(template, {
    title: PRODUCT_NAME,
    description,
    canonical: "/",
    structuredData: structuredData(description),
    body,
  });
}

/** Return one page's parent identities, from its direct parent upward. */
function pageAncestors(page, registry) {
  const chain = [];
  for (let id = page.parent; id; id = registry.pages[id].parent) chain.push(id);
  return chain;
}

/** Return the class attribute of the given names, or nothing when every name is empty. */
function classes(...names) {
  const list = names.filter(Boolean);
  return list.length ? ` class="${list.join(" ")}"` : "";
}

function currentPage(id, page) {
  return id === page.id ? ` aria-current="page"` : "";
}

function navigationGroup(open, content) {
  return (
    `<div${classes("docs-subs", open && "open")}${open ? "" : " inert"}>` +
    `<div>${content}</div></div>`
  );
}

const GROUP_MARK = `<i aria-hidden="true">›</i>`;

function navigationBranch(id, page, ancestors, depth, registry) {
  const entry = registry.pages[id];
  const open = id === page.id || ancestors.includes(id);
  const group = entry.children.length > 0;
  const link =
    `<a${classes(group && "has", depth > 1 && "sub", id === page.id && "on", open && "open")}` +
    ` data-depth="${depth}" href="${docsAddress(id)}"${currentPage(id, page)}>` +
    `${escapeHtml(entry.nav)}${group ? GROUP_MARK : ""}</a>`;
  const children = entry.children
    .map((child) =>
      navigationBranch(child, page, ancestors, depth + 1, registry),
    )
    .join("");
  return `<div>${link}${group ? navigationGroup(open, children) : ""}</div>`;
}

function pageNavigation(page, registry) {
  const ancestors = pageAncestors(page, registry);
  const sections = registry.sections.map((section) => {
    const open = section.title === page.section;
    const { children } = registry.pages[section.page];
    return (
      `<div class="docs-nav-section"><h6${classes(section.page === page.id && "on")}>` +
      `<a${classes(children.length > 0 && "has", open && "open")}` +
      ` href="${docsAddress(section.page)}"${currentPage(section.page, page)}>` +
      `${escapeHtml(section.title)}${children.length ? GROUP_MARK : ""}</a></h6>` +
      navigationGroup(
        open,
        children
          .map((id) => navigationBranch(id, page, ancestors, 1, registry))
          .join(""),
      ) +
      `</div>`
    );
  });
  return (
    `<nav class="docs-nav" id="docs-pages" aria-label="Documentation pages">` +
    `<a${classes("home", page.id === "home" && "on")} href="${docsAddress("home")}"${currentPage("home", page)}>` +
    `${escapeHtml(registry.pages.home.nav)}</a>${sections.join("")}</nav>`
  );
}

function breadcrumbs(page, registry) {
  const home = escapeHtml(registry.pages.home.nav);
  if (page.id === "home") return `<div class="docs-crumbs">${home}</div>`;
  const section = registry.sections.find(({ title }) => title === page.section);
  const chain = [...pageAncestors(page, registry).reverse(), page.id];
  const crumbs = chain.map((id, index) => {
    const label = escapeHtml(index ? registry.pages[id].nav : section.title);
    return id === page.id ? label : `<a href="${docsAddress(id)}">${label}</a>`;
  });
  return (
    `<div class="docs-crumbs"><a href="${docsAddress("home")}">${home}</a>` +
    `${crumbs.map((crumb) => `<span>/</span>${crumb}`).join("")}</div>`
  );
}

function neighbours(page, registry) {
  const order = ["home", ...registry.order];
  const at = order.indexOf(page.id);
  const link = (id, direction, label) => {
    if (id === undefined) return "<span></span>";
    const nav = escapeHtml(registry.pages[id].nav);
    return (
      `<a class="${direction}" href="${docsAddress(id)}"><small>${label}</small>` +
      `<b>${direction === "previous" ? `← ${nav}` : `${nav} →`}</b></a>`
    );
  };
  return (
    `<div class="docs-pn">${link(order[at - 1], "previous", "Previous")}` +
    `${link(order[at + 1], "next", "Next")}</div>`
  );
}

function cards(items) {
  const links = items.map(
    ({ id, title, text }) =>
      `<a href="${docsAddress(id)}"><b>${escapeHtml(title)}</b><span>${escapeHtml(text)}</span></a>`,
  );
  return `<div class="docs-cards">${links.join("")}</div>`;
}

function articleBody(page, registry) {
  const title = `<h1 id="${escapeHtml(page.titleId)}">${escapeHtml(page.title)}</h1>`;
  if (page.id !== "home")
    return (
      title +
      `<div class="docs-meta docs-meta-page">Last updated ${page.updated} · ${page.readingMinutes} min read</div>` +
      `<div class="docs-markdown">${page.html}</div>`
    );
  const popular = registry.popular.map((id) => registry.pages[id]);
  return (
    `<div class="docs-hero">${title}<div class="docs-markdown docs-home-markdown">${page.html}</div></div>` +
    cards(
      registry.sections.map((section) => ({
        id: section.page,
        title: section.title,
        text: section.description,
      })),
    ) +
    (popular.length
      ? `<h2 class="docs-popular-title" id="popular">Popular pages</h2>` +
        cards(
          popular.map(({ id, title, summary }) => ({
            id,
            title,
            text: summary,
          })),
        )
      : "")
  );
}

function contents(page) {
  const links = page.headings.map(
    ({ id, title }) =>
      `<a href="${docsAddress(page.id, id)}">${escapeHtml(title)}</a>`,
  );
  return `<aside class="docs-toc"><h6>On this page</h6><div>${page.id === "home" ? "" : links.join("")}</div></aside>`;
}

/**
 * Return one page's document in the layout the interactive documentation draws.
 *
 * The markup repeats the class names of the components in `web/src/features/docs/`, so `docs.css`
 * places both the same way and the page stays still when the interactive documentation replaces it.
 */
function documentationDocument(template, page, registry) {
  const body =
    `<div class="docs-shell static-docs"><header class="docs-header">` +
    `<div class="docs-header-start"><div class="docs-brand">` +
    `<a class="docs-logo" href="/"><span class="brand"><span class="brand-text">${PRODUCT_NAME}</span></span></a>` +
    `<a class="docs-home-link" href="${docsAddress("home")}">Docs</a></div></div>` +
    `<div class="docs-right"><a class="docs-button primary" href="/">Return to app</a></div></header>` +
    `<div${classes("docs-layout", page.id === "home" && "nohome")}>${pageNavigation(page, registry)}` +
    `<main><article><div class="docs-page-tools"><a class="docs-menu-trigger" href="#docs-pages" aria-label="Documentation pages">` +
    `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4h12M2 8h12M2 12h12" /></svg></a></div>` +
    `${breadcrumbs(page, registry)}${articleBody(page, registry)}${neighbours(page, registry)}</article></main>` +
    `${contents(page)}</div></div>`;
  return render(template, {
    title: docsTitle(page),
    description: pageDescription(page.summary),
    canonical: docsAddress(page.id),
    body,
  }).replace(TEMPLATE_HTML, '<html lang="en" class="docs-active">');
}

function appDocument(template, { title, description, canonical }) {
  return render(template, {
    title,
    description,
    canonical,
    noindex: true,
    body: "",
  });
}

/**
 * Write the home document, every page document, the two app shells and the page list.
 *
 * `registry` carries the compiled pages with their image addresses resolved, `repositoryUrl` the
 * validated repository address the home document links. A template that lacks one of the four
 * markers the writer replaces is a build error.
 */
export async function writeDocuments({
  distDirectory,
  registry,
  repositoryUrl,
}) {
  const template = await readFile(join(distDirectory, "index.html"), "utf8");
  for (const marker of [
    TEMPLATE_HTML,
    TEMPLATE_TITLE,
    TEMPLATE_HEAD_END,
    TEMPLATE_ROOT,
  ])
    if (!template.includes(marker))
      throw new Error(
        `Wiki build: the built index.html has no ${marker} marker`,
      );
  const documents = join(distDirectory, "documents");
  await mkdir(join(documents, "docs"), { recursive: true });
  await writeFile(
    join(distDirectory, "index.html"),
    homeDocument(template, registry, repositoryUrl),
  );
  for (const page of Object.values(registry.pages))
    await writeFile(
      join(documents, "docs", `${page.id}.html`),
      documentationDocument(template, page, registry),
    );
  const appDescription = pageDescription(registry.pages.home.summary);
  await writeFile(
    join(documents, "feedback.html"),
    appDocument(template, {
      title: "Feedback · course-explorer",
      description: appDescription,
      canonical: "/feedback",
    }),
  );
  await writeFile(
    join(documents, "scan.html"),
    appDocument(template, {
      title: "Scan code · course-explorer",
      description: appDescription,
      canonical: "/scan",
    }),
  );
  await writeFile(
    join(distDirectory, "pages.json"),
    `${JSON.stringify({ pages: ["home", ...registry.order] })}\n`,
  );
}
