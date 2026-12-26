/**
 * Vite virtual-module plugin that builds the configured wiki, emits only selected local images and
 * writes the documents a reader without JavaScript loads.
 */
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildWiki, readWikiMeta } from "./build.mjs";
import { writeDocuments } from "./documents.mjs";

const virtualId = "virtual:wiki";
const resolvedVirtualId = `\0${virtualId}`;
const metaVirtualId = "virtual:wiki-meta";
const resolvedMetaVirtualId = `\0${metaVirtualId}`;

/** Return a Vite plugin that serves the configured wiki through virtual modules. */
export function wikiPlugin({
  repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../.."),
} = {}) {
  let sourceFiles = new Set();
  let registry = null;
  let assets = {};
  let base = "/";
  let root = process.cwd();
  return {
    name: "configured-wiki",
    enforce: "pre",
    configResolved(config) {
      base = config.base;
      root = config.root;
    },
    async resolveId(id) {
      if (id === virtualId) return resolvedVirtualId;
      if (id === metaVirtualId) return resolvedMetaVirtualId;
      return null;
    },
    async load(id) {
      if (id === resolvedMetaVirtualId) {
        const { repositoryUrl } = await readWikiMeta({ repoRoot });
        sourceFiles.add(resolve(repoRoot, "config/wiki.json"));
        return `export default ${JSON.stringify({ repositoryUrl })};`;
      }
      if (id !== resolvedVirtualId) return null;
      const built = await buildWiki({ repoRoot });
      registry = built.registry;
      assets = built.assets;
      const imports = [];
      const tokens = [];
      for (const [index, [token, file]] of Object.entries(assets).entries()) {
        // Every wiki image keeps its own file, so a document without JavaScript can address it.
        imports.push(
          `import asset${index} from ${JSON.stringify(`${file}?url&no-inline`)}`,
        );
        tokens.push([token, index]);
      }
      const pages = Object.fromEntries(
        Object.entries(registry.pages).map(([id, page]) => {
          let html = page.html;
          for (const [token, index] of tokens)
            html = html.replaceAll(token, `__WIKI_IMPORTED_ASSET_${index}__`);
          return [id, { ...page, html }];
        }),
      );
      const module =
        `${imports.join("\n")}\nconst pages = ${JSON.stringify(pages)};\n` +
        `const assets = [${tokens.map(([, index]) => `asset${index}`).join(",")}];\n` +
        `for (const page of Object.values(pages)) page.html = page.html.replace(/__WIKI_IMPORTED_ASSET_(\\d+)__/g, (_, index) => assets[Number(index)]);\n` +
        `export default ${JSON.stringify({ ...registry, pages: "__PAGES__" }).replace('"__PAGES__"', "pages")};`;
      sourceFiles = new Set([
        resolve(repoRoot, "config/wiki.json"),
        ...Object.values(registry.pages).map((page) =>
          resolve(repoRoot, page.sourcePath),
        ),
        ...Object.values(assets),
      ]);
      return module;
    },
    async handleHotUpdate({ file, server }) {
      if (!sourceFiles.has(resolve(file))) return;
      const modules = [];
      for (const id of [resolvedVirtualId, resolvedMetaVirtualId]) {
        const module = server.moduleGraph.getModuleById(id);
        if (module) {
          server.moduleGraph.invalidateModule(module);
          modules.push(module);
        }
      }
      return modules;
    },
    generateBundle() {
      for (const path of sourceFiles) this.addWatchFile(path);
    },
    async writeBundle(options, bundle) {
      // A build without the wiki module, such as the solver command bundle, writes no documents.
      // The documents are written here rather than in `closeBundle` so the precompression plugin's
      // own `writeBundle` pass still sees them.
      if (!options.dir || registry === null) return;
      const urls = new Map();
      for (const output of Object.values(bundle)) {
        if (output.type !== "asset") continue;
        for (const original of output.originalFileNames ?? [])
          urls.set(resolve(root, original), `${base}${output.fileName}`);
      }
      const pages = Object.fromEntries(
        Object.entries(registry.pages).map(([id, page]) => {
          let html = page.html;
          for (const [token, file] of Object.entries(assets)) {
            const url = urls.get(resolve(file));
            if (!url)
              throw new Error(
                `Wiki build: the document build did not emit ${file} (root ${root}; keys ${[...urls.keys()].slice(0, 3).join(", ")})`,
              );
            html = html.replaceAll(token, url);
          }
          return [id, { ...page, html }];
        }),
      );
      await writeDocuments({
        distDirectory: options.dir,
        registry: { ...registry, pages },
        repositoryUrl: registry.repositoryUrl,
      });
    },
  };
}
