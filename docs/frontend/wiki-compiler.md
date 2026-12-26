# Wiki compiler

The wiki compiler selects the configured Markdown pages, compiles them into sanitized HTML and metadata, and emits the registry the docs view renders.

## buildWiki and the selection

`readWikiMeta({ repoRoot })` in `web/tools/wiki/build.mjs` resolves the repository root with `realpath`, reads `config/wiki.json` and validates its shape. It returns `repositoryUrl` and `repositoryRef`, and `buildWiki({ repoRoot })` calls the same reader before it reads any page. A read failure and invalid JSON each fail with one message.

The configuration is validated before any page is read:

- `repositoryUrl` must parse as an HTTPS `github.com` URL with no credentials, query or fragment and one owner and repository in the path, and `repositoryRef` must be nonblank text.
- `home.id` must be `home`, sections must be an array, and every section needs a nonblank title, a nonblank description and a `page` object that is validated as one of its pages.
- A page needs a nonblank `id` matching `PAGE_ID_PATTERN`, the page-id grammar that `web/tools/wiki/address.mjs` owns, and unique across the selection, a `nav` of at most 32 characters, a source path, and an array of children. An omitted `children` reads as an empty list.
- A source path holds no backslash and no empty, `.` or `..` segment, and is unique across the selection.
- A page nested deeper than `maxNavDepth` (3) fails the build.
- `popular` must be an array of known page identities with no duplicates.

`addPage` records each page with its `parent` identity, its section and its child items, then the pages are read in navigation order. The home page and each section's page are recorded with a null parent, and every other page is nested under its parent's `children`. The result carries the registry and the asset map. The registry holds:

- `repositoryUrl`, the validated address without a trailing slash or `.git`
- `pages`
- `sections`, each with its title, description and the section's page identity
- `order`, each section's page followed by its descendants, section by section, with the home page left out
- `popular`

## Source selection and containment

`selected(absolutePath, sourcePath)` resolves the destination with `realpath` first, so a symbolic link cannot satisfy the containment check. It fails in five cases:

- the destination is missing
- the resolved path is outside the repository root
- the resolved path is not inside `docs/`
- the extension differs from the extension in the configured path
- the destination is not a regular file

It returns the resolved absolute path, the repository-relative path and `updated`, the source's modification time as a date. Every later read uses that resolved path.

## Markdown compilation

`compileMarkdown` in `web/tools/wiki/markdown.mjs` runs one unified pipeline: `remarkParse`, `remarkGfm`, the local `remarkWiki` plugin, `remarkRehype` with `allowDangerousHtml: false`, `rehypeSanitize` with an extended schema, `rehypeHighlight` with `detect: false`, one inline plugin that appends an anchor to each `h2`, and `rehypeStringify`.

`remarkWiki` does four things:

- `resolveMarkdownReferences` replaces link and image references with links and images built from their definitions and drops the definitions from the tree.
- One `GithubSlugger` gives every heading its id.
- A blockquote whose first paragraph opens with `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]` becomes a `div` with the `callout` class and the kind class from `ALERTS`. The kinds are `note`, `tip`, `inf` for IMPORTANT, and `warn` for WARNING and CAUTION. Its first paragraph becomes `div.callout-body` with the matched word as a leading bold label, and the marker itself is dropped.
- `resolveDestination` maps every link, definition and image destination.

The sanitize schema is `defaultSchema` with `clobberPrefix: ""`, `id` and the `anc` class allowed on every element, the callout classes allowed on a `div`, and `target="_blank"` with `rel="noopener noreferrer"` allowed on an `a`.

The metadata pass reads the parsed tree.

- The first `h1` becomes `title` and its slug becomes `titleId`. The page id is the title when the page has no `h1`.
- Every `h2` fills `headings`.
- The first top-level paragraph is the `summary`, with the first line of the page text as a fallback.
- `text` is the whole document as plain text.
- `readingMinutes` is the word count divided by 200, rounded up and at least one.

The compiled `h1` element is left out of the HTML because `DocsArticle` renders the title itself.

## URL mapping

`resolveDestination(destination, image)` maps each destination:

| Destination | Result |
|---|---|
| `http:`, `https:`, `mailto:` or protocol-relative | Written as it is |
| A fragment with no path | The page's address with the heading, `/docs/<pageId>#<heading>`, or `/docs#<heading>` on the home page |
| A `.md` path that names a selected page | That page's address, with `#<heading>` when the link carries one |
| Any other path | `<repositoryUrl>/blob/<encoded ref>/<encoded segments>` with the fragment kept, and a link gets `target="_blank"` and `rel="noopener noreferrer"` |
| A path that names a directory, or one that ends with a slash | The same address with `tree` in place of `blob` |
| A local image path | Its asset token, and a path with no token fails the build |

A relative destination resolves against the page's repository path, and a destination that starts with one slash resolves against the repository root. A destination that starts with two slashes is protocol-relative and is left as it is. The path check `path.endsWith(".md")` runs before the repository fallback, so a Markdown file that is not selected becomes a GitHub address.

Every documentation address is built by `docsAddress(pageId, heading?)` in `web/tools/wiki/address.mjs`. That module also owns `PAGE_ID_PATTERN`, the page-id grammar the build validates, `docsPageAt(pathname)`, which returns `home` for `/docs` and one page id for `/docs/<id>`, and `docsTitle(page)`, which returns the document title. A heading is percent-encoded once, so every caller passes the decoded heading.

The directory set is collected in a pre-pass over the page's non-remote links. A link that ends with a slash, or that has no extension and whose last segment does not start with a dot, is `stat`ed, and a path that names a directory is recorded.

## Images, tokens and the Vite plugin

`buildWiki` visits every `image` node in the selected page. A remote destination is skipped. The build fails in three cases:

- a local destination with a fragment or a query
- a destination that resolves outside the repository
- an extension outside `imageExtensions` (`png`, `jpg`, `jpeg`, `gif`, `webp`, `svg`)

A local file that passes those checks goes through `selected`. Each resolved path gets the token `__WIKI_ASSET_<n>__`, the assets map returns that token with the absolute path, and the image's URL in the page is replaced through `imageTokenByPath`, keyed by the resolved URL path of the page.

`wikiPlugin` in `web/tools/wiki/plugin.mjs` serves two virtual modules.

- `virtual:wiki-meta` exports `{ repositoryUrl }` from `readWikiMeta`, so the app shell reads the repository address without loading the registry.
- `virtual:wiki` runs `buildWiki`, imports each asset as `${file}?url&no-inline`, replaces every token in the page HTML with `__WIKI_IMPORTED_ASSET_<index>__`, and emits a module that assigns the imported URLs back onto the HTML and exports the registry. The `no-inline` form keeps a small image in its own file, so a document without JavaScript can address it.

`handleHotUpdate` invalidates both virtual modules when a watched file changes, and `generateBundle` adds `config/wiki.json`, every selected page and every asset to the watch list.

The same plugin writes the documents a reader without JavaScript loads. Its `writeBundle` hook runs after the bundle is written and before the precompression plugin's pass. It resolves each image token to the emitted asset address, then `writeDocuments({ distDirectory, registry, repositoryUrl })` in `web/tools/wiki/documents.mjs` writes five outputs:

- it rewrites `dist/index.html` into the home document
- it writes `dist/documents/docs/<id>.html` for every registry page
- it writes `dist/documents/feedback.html` and `dist/documents/scan.html`
- it writes `dist/pages.json` with the page ids in reading order, home first

The page documents repeat the markup and class names of the interactive docs layout and carry `class="docs-active"` on their `<html>` element. A template without its `<html lang="en">`, title, head end or root marker fails the build.

## The registry and the docs view

The registry contracts are `DocsPage`, `DocsSection` and `DocsRegistry` in `web/src/features/docs/types.ts`. `registry.ts` binds `virtual:wiki` and adds `isDocsPageId`, `getDocsNeighbours` and `getDocsAncestors`, and `repository.ts` binds `virtual:wiki-meta` and exports `DOCS_REPOSITORY_URL`.

A page carries its `title` and `titleId`, its `nav`, its `summary`, its `text` and `html`, its `headings`, its `readingMinutes`, its `sourcePath`, its `updated` date, its `children` identities, its `parent` identity and its `section` title. `DocsSection` carries the section `title`, its `description` and the `page` identity of the section's own page.

The view components work as follows:

- `useDocsRoute` reads `docsPageAt(location.pathname)` and the decoded heading from `location.hash`. It returns a `DocsPageId` and throws `Error("Unknown documentation page")` for an identity the registry does not hold, because the server answers 404 for such a page.
- `openDocsAddress(address)` returns without writing when the address equals `location.pathname + location.hash`, and otherwise writes one history entry and notifies the mounted reader. The hook also listens to `popstate` and `hashchange`.
- `DocsShell` routes a left, unmodified click on any `a[href^="/docs"]` inside the shell through `docsPageAt` and `openDocsAddress`. The sidebar, breadcrumbs, cards, page navigation, search results, table of contents and article links all navigate in place.
- `DocsShell` sets the document title from `docsTitle`, scrolls to the top on a page change and to the heading, and adds `docs-navigated` to the shell after the first page change so a page change fades in and the first page does not. It has no not-found article, because the server never serves one.
- `DocsSidebar` renders the home entry and one header row per section with a toggle button and a link to the section page. It keeps the expanded section titles in a set, so each toggle opens and closes its own section, and it adds the current page's section when the page changes.
- The section link toggles its section without navigating when the section page is already the open page, and otherwise opens the section and navigates.
- `SidebarBranch` initializes each group's open state from the current route and opens it when the route enters its page or a descendant, through `getDocsAncestors`. A closed group and its subtree carry `inert`, so their links stay unreachable until the group opens.
- On a phone the section and branch titles are toggle buttons that open the same groups.
- `DocsArticle` renders the breadcrumbs, the title, the updated date and the reading time, the sanitized HTML and the page navigation, and on a phone it puts the page-tools row above the breadcrumbs.
- `DocsPageTools` holds the phone search and the Documentation menu trigger at the right. The served page documents repeat this frame with the menu trigger alone in the page-tools row.
- `DocsBreadcrumbs` builds the chain from the current page's parents and shows the home entry, the section title and the pages below the section page.
- `DocsMenu` owns the phone menu: the search row with Close, the nested `DocsSidebar`, and the GitHub link. On desktop the header keeps the search and GitHub link and the layout keeps `DocsSidebar`.
- `DocsHome` renders the home Markdown and one card per section with the section title and description.
- `DocsToc` observes the heading elements and marks the active one.
- `DocsPageNavigation` follows `DOCS_ORDER` through `getDocsNeighbours`, and `.docs-pn > a` in `docs.css` sets `flex: 0 1 210px` with `min-width: 0` and `overflow-wrap: anywhere`. Each link therefore has a basis of 210 pixels, shrinks when the article is narrower, and wraps its label.
- `DocsSearch` matches the query against the title and the text of each page, ranks a title that starts with the query before one that contains it and both before a text-only match, and shows the extract around the first hit.
- `usePage` in `web/src/app/usePage.ts` owns the app and docs paths and their history entries, and `App` sets the document language to English while the docs path is open.
- `WebFeatures` in `web/src/app/WebFeatures.tsx` returns the server's docs page while the feature read is pending.
- `DocsSurface` in `web/src/app/DocsSurface.tsx` keeps that served page on screen until the docs shell chunk is ready, or leaves it in place when that chunk fails.

## Tests

| Test file | Covers |
|---|---|
| `web/tools/wiki/build.test.mjs` | The wiki build and its document output |
| `web/src/app/DocsSurface.test.ts` | The server page held until the docs shell chunk is ready, and a later mount drawing the interactive docs on its first frame |

`web/tools/wiki/build.test.mjs` checks these cases:

- only configured pages in navigation order, and failure for a missing source or a source outside `docs/`
- an empty page built from source metadata
- cross-page and same-page destinations
- duplicated headings receiving distinct slugs
- a script, an event handler and a `javascript:` address not reaching the HTML
- three-level navigation with a fourth level failing
- root-relative links and images from a nested page
- the GitHub `blob` and `tree` fallbacks
- a missing image failing
- external and protocol-relative destinations left alone
- one head-complete document per page with its article text and the page list, the interactive layout classes, the `docs-active` html class, the open section, its heading links and its next page link

## Where a change belongs

- A Markdown construct that should render differently belongs in the `remarkWiki` transform or in the sanitize schema in `markdown.mjs`.
- A destination form belongs in `resolveDestination`, and an image format belongs in `imageExtensions`.
- An address form belongs in `address.mjs`, and the document a reader without JavaScript loads belongs in `documents.mjs`.
- A registry field belongs in `buildWiki` and in `DocsPage`, and the component that shows it belongs beside the other view components.
- The page selection belongs in the wiki configuration, and the tracked template under `examples/config/` is what a fresh copy starts from.
