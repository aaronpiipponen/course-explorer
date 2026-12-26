# Documentation wiki

Docs renders the project's Markdown pages inside the app from a fixed selection, in English and without a profile.

## The pages the configuration selects

The wiki shows the Markdown files that the wiki configuration names, in the order it names them. The configuration holds one home page and a list of sections. Each section has a title, a description and one page of its own, and the section's remaining pages are nested under that page.

A page may hold children, and a child may hold children of its own, so the navigation reaches three levels with the section's page at the first. Every page entry carries a navigation label, which is the word the sidebar, the breadcrumbs and the previous and next links show.

Only the named files are part of the wiki, and every other repository file is read on GitHub instead. The tracked template is `examples/config/wiki.json`, and the file a running copy reads is the ignored `config/wiki.json` that is copied from the template at setup.

Changing the selection changes the wiki of that copy alone. [Configuration](/docs/backend/configuration.md) lists the wiki configuration with the other configuration files.

The excerpt below is taken from the tracked template. It shows one section with its page and the page's two children, with the repository and home fields and the other sections left out.

```json
{
  "sections": [
    {
      "title": "Architecture",
      "description": "The parts of the system, how they connect, and the boundaries between them.",
      "page": {
        "id": "architecture",
        "path": "docs/architecture/README.md",
        "nav": "Architecture overview",
        "children": [
          {
            "id": "system-context",
            "path": "docs/architecture/system-context.md",
            "nav": "System context",
            "children": []
          },
          {
            "id": "boundaries",
            "path": "docs/architecture/boundaries.md",
            "nav": "System boundaries",
            "children": []
          }
        ]
      }
    }
  ]
}
```

The diagram follows the selection, the build, the reading of a page and the documents served without JavaScript.

![The wiki configuration, the selected Markdown pages and the local images they reference feed the wiki build compiler, which produces the page records of the registry that the wiki reader shows. The registry also feeds the document writer, which produces the served documents and the pages list that the web server reads for page addresses and the sitemap. A dashed arrow marks that a link to a file the wiki does not render becomes an address in the GitHub repository.](/docs/diagrams/wiki-build.svg)

## Reading a page

A page shows its title, with the date of its source file and a reading time under it.

The home page shows the home Markdown, then one card for each configured section with the section title and its description, and each card opens the section's page. When the configuration lists popular pages, the home page adds a **Popular pages** panel with one card for each, showing its title and summary.

Every heading carries one stable id, so a heading can be linked from anywhere in the wiki or from a page on GitHub. The same heading twice on one page gets two distinct ids. Only a second-level heading carries a visible anchor link. [Wiki compiler](/docs/frontend/wiki-compiler.md#markdown-compilation) states how the build derives the title, the summary, the date, the reading time and the heading ids.

Above the article, breadcrumbs lead from the home page through the section title and the pages below the section page. On the section's own page the crumb is the home label and the section title with no link on the title.

Beside the article, the sidebar lists the home entry above one row for each section. A section title and a page with children carry one link with an arrow.

- On the entry's own page its link closes or opens the group and leaves the page in place.
- On any other page its link opens the entry's page and opens the group.

An entry opens its group when it or a page below it is the open page, and several sections and groups can be open at once. The navigation keeps a stable scrollbar gutter.

On a phone the page-tools row above the breadcrumbs holds a search field and, at its right, the menu button. That button slides the Documentation menu in from the right.

The menu carries another search field, the nested page structure and the GitHub link. It closes on its Close button, on a page link, on Escape or on a press outside it. The menu navigation scrolls inside the menu while the page behind it stays fixed.

A section title is a button and a page title with children is a button, and each button toggles its group without leaving the menu. A section or page with children shows an **Overview** entry that opens that section or page itself, followed by the configured children, so every nested link follows the `children` of `config/wiki.json`. **Overview** is styled and indented like the other pages under the parent.

Opening a page by its address leaves the navigation scroll position in place. A link outside the visible part sits out of view until the sidebar or the menu list scrolls. On a phone the whole menu is bounded by the header and the screen bottom, and its navigation scrolls on its own.

Below the article, the previous and next links follow the configuration order, so the first page of the wiki follows the home page. On a narrow screen the two links shrink with the article, and a long navigation label wraps inside its own link.

The "On this page" list beside the article gives the page's second-level headings and marks the one the reader is at.

The first page takes the place of the served page without a fade, and a page opened from it fades in. A section toggle, a page entrance, a scroll to a heading and the return to the app animate under normal motion.

Each of them follows the operating system's reduced-motion preference, so with reduced motion the section, the page, the heading position and the app change at once.

Each page has one address of its own: `/docs` for the home page and `/docs/<id>` for every other page, with an optional `#<heading>` fragment. The reader opens a page by its path and keeps the heading in the fragment, and a click on a wiki link changes the address without a full document load. A heading link scrolls to its heading. The server answers 404 for an address that the configuration does not hold.

## The documents served without JavaScript

A reader that runs no JavaScript receives the page's text at the page's address. The build writes one document per configured page, and the document at `/` is the home document.

The home document carries the project name, the home sentence, and links to every section and the repository.

Every documentation document at `/docs` and `/docs/<id>` carries the layout of the interactive documentation: the header, the page list, the breadcrumbs, the article and the previous and next links.

A page document at `/docs/<id>` carries its title, metadata, text with its images and on-page contents. The documentation home page at `/docs` carries its title, the home text, one card for each section and the popular pages.

Only the open page's section and ancestors are open, and a closed group carries `inert`, so every section stays reachable through its own link. The docs header carries the product mark, Docs and Return to app.

On a phone the page-tools row above the breadcrumbs holds the menu control alone, and that control links to the page list, which follows the article.

The app keeps the served page on screen through the feature read and the chunk load, then replaces it when the interactive documentation takes over. The `/feedback` and `/scan` documents carry `noindex`.

The page documents are the pages' only served copies outside the app. The build writes the page list once, and the server reads it to answer a page address and to build the sitemap. A page address is `/docs` for the home page or `/docs/<id>` for one page, and `/docs/home` is not an address.

`/robots.txt` allows every crawler and names the sitemap, and `/sitemap.xml` lists the home address and every page at the site address that `WEB_APP_URL` sets. [Web API](/docs/backend/interfaces/web-api.md#serving-the-browser-app) states the routes and their answers.

## The search

On desktop the search sits in the header. On a phone a search field sits above the breadcrumbs, and the Documentation menu carries the same search beside Close.

Each field reads the compiled page text in the browser and matches a plain substring, ignoring case, in the title or in the text of the home page and every selected page.

The results list pages in three groups:

1. pages whose title starts with the query
2. pages whose title contains the query
3. pages that match only in their text

The pages inside each group keep the navigation order. A match shows the title and a short extract of the text around the match.

The result list is capped to the window under the sticky header, and it scrolls in its own region with the wiki's one shared scrollbar. The `/` key focuses the page search, or the menu search while the menu is open, and Escape closes the results.

The header stays one row at every width. On desktop it carries the `course-explorer` mark, Docs, the search, GitHub and Return to app. On a phone it carries the `course-explorer` mark, Docs and Return to app.

The header reports its measured height to the document root, and that height places the Documentation menu below the header on a phone and sets the space a heading anchor leaves below it.

## Links from a page

The author writes repository links with a leading slash, and the build rewrites them for the reader.

| Link in a page | What the reader gets |
|---|---|
| A page the configuration names | That page in the wiki, at the named heading when the link carries a heading |
| A heading on the same page | The heading on the page |
| Any other file in the repository | The file's address in the project's GitHub repository, opened in another browser tab |
| A repository folder | The folder's address in the project's GitHub repository, opened in another browser tab |
| An external site | The address as the author wrote it |

The build turns a link to a named page into a wiki address and a link to any other file into a GitHub address. The selected sources are checked and the destinations a page links to are not, so every link and its heading is the author's to verify. [Wiki compiler](/docs/frontend/wiki-compiler.md#url-mapping) states the address grammar and the one builder every wiki address uses.

## Images

An image a page embeds from the repository is bundled into the wiki build and served with the app, whether the path is written from the repository root or relative to the page. A named image that the build cannot find, and an image in an unsupported format, fail the build. An image on an external site is left as the author wrote it.

## The Markdown the wiki renders

The wiki renders GitHub-flavored Markdown. A table is drawn as a table and a fenced code block is highlighted by the language tag on its fence.

A table scrolls sideways when a cell holds a word wider than the article, and neither a table cell nor an inline code span inside a cell breaks a word in the middle.

A blockquote that opens with `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]` becomes one callout of that kind, and the kind word labels it. WARNING and CAUTION share one style.

Page markup is sanitized before the app shows it, so a script element, an inline event handler and a `javascript:` link address are dropped and the rest of the page is rendered.

## Seeing an edit

The build reads the selected files when the app is built, so a served copy shows an edit after the app is built again. A development server rebuilds the registry when a selected page, the configuration file or a bundled image changes.

## The wiki in the app

The wiki is English only, and its own controls are English whatever the profile language is. It opens from **Docs** with a full document load.

The docs view then loads as a separate chunk, while the app keeps the server-rendered page visible through the feature read and the chunk load. If that chunk cannot load, the static page stays and only the interactive docs controls are lost.

**Return to app** and the `course-explorer` mark in its header return to the app. **GitHub** opens the repository address that `repositoryUrl` in `config/wiki.json` sets in another browser tab. It sits beside Return to app on desktop and in the Documentation menu on a phone. The app's top bar and phone More sheet carry the same **GitHub** link from the wiki metadata.

A page is compiled text with its images, so the app renders it from the built registry. Opening the wiki writes no profile field, so the open tab and the course sets are there when the app returns.

The build, its selection rules, its Markdown pipeline and the tests that cover it are described in [Wiki compiler](/docs/frontend/wiki-compiler.md).
