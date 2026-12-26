/** Real-browser proof that the served graph finds and clears one minimum route in a worker. */
import assert from "node:assert/strict";
import test from "node:test";
import { openBrowserSession, seedApp } from "./browser-fixture.mjs";

/** Read the served graph's nodes, connections and route rows. */
async function readDrawing(page) {
  return page.evaluate(() => {
    const nodes = [...document.querySelectorAll(".react-flow__node")].map(
      (element) => {
        const connector = element.querySelector(".graph-connector");
        return {
          id: element.getAttribute("data-id"),
          lit: element.classList.contains("rt"),
          root: element.querySelector(".graph-course.root") !== null,
          completed:
            element.querySelector(".graph-course.done") !== null ||
            element.querySelector(".graph-module.done") !== null,
          connector: connector !== null,
          label: connector?.textContent?.trim() ?? null,
          code: element.querySelector(".tile-code .code")?.textContent ?? null,
        };
      },
    );
    const edges = [...document.querySelectorAll(".react-flow__edge")].map(
      (element) => {
        const label = element.getAttribute("aria-label") ?? "";
        return {
          id: element.getAttribute("data-id"),
          lit:
            element
              .querySelector("g[style]")
              ?.getAttribute("style")
              ?.includes("--dl") ?? false,
          source: label.match(/^Edge from (\S+) to /)?.[1] ?? null,
          target: label.match(/ to (\S+)$/)?.[1] ?? null,
        };
      },
    );
    const rows = [
      ...document.querySelectorAll(".route-panel.open .route-row"),
    ].map(
      (element) =>
        element.querySelector(".course-list-code")?.textContent ?? "",
    );
    return { nodes, edges, rows };
  });
}

test(
  "finds and clears a minimum route in the served app",
  { timeout: 90000 },
  async () => {
    const { browser, context, page, baseUrl, pageErrors } =
      await openBrowserSession();
    try {
      await seedApp(page, baseUrl, {
        tab: "prerequisites",
        rootCourseId: "mock-observation",
      });
      await page.locator(".routebox .rbtn").waitFor({ state: "visible" });
      await page.waitForFunction(() => {
        const button = document.querySelector(".routebox .rbtn");
        return button !== null && button.disabled === false;
      });
      assert.equal(await page.locator(".route-panel.open").count(), 0);

      const workers = [];
      page.on("worker", (worker) => workers.push(worker));
      await page.locator(".routebox .rbtn").click();
      await page
        .locator(".route-panel.open .route-tag")
        .waitFor({ state: "visible" });
      await page.waitForFunction(() => {
        const panel = document.querySelector(".route-panel.open");
        const total = panel?.querySelector(".route-total");
        return (
          total !== null &&
          total !== undefined &&
          total.textContent.trim() !== "" &&
          panel.querySelector(".route-spinner") === null &&
          panel.querySelector(".route-error") === null
        );
      });
      assert.equal(
        await page.locator(".route-panel.open .assumed-note").count(),
        0,
      );
      assert.equal(workers.length >= 1, true, "the route runs in a worker");

      await page.locator(".route-panel.open .route-expand").click();
      const row = page.locator(".route-panel.open .route-row").first();
      await row.waitFor({ state: "visible" });
      const rowText = await row.innerText();
      assert.match(rowText, /DEMO\./);

      // The lighting rule, read from the served drawing: every listed course is lit and joined to
      // the root by lit connections, no completed course is lit, and no lit box floats alone.
      await page.waitForFunction(
        () =>
          document.querySelectorAll(".react-flow__node.rt").length > 0 &&
          document.querySelectorAll(".react-flow__node.dim").length > 0,
      );
      const lighting = await readDrawing(page);
      const litNodes = new Set(
        lighting.nodes.filter((node) => node.lit).map((node) => node.id),
      );
      const litTargets = new Set(
        lighting.edges.filter((edge) => edge.lit).map((edge) => edge.target),
      );
      const litSources = new Set(
        lighting.edges.filter((edge) => edge.lit).map((edge) => edge.source),
      );
      const litCodes = new Set(
        lighting.nodes
          .filter((node) => node.lit)
          .map((node) => node.code)
          .filter((code) => code !== null),
      );
      // The drawing holds no numeric requirement box: a connector reads AND, OR or a located
      // reason, never a pick count or a credit range.
      for (const node of lighting.nodes.filter((item) => item.connector))
        assert.doesNotMatch(
          node.label ?? "",
          /^(pick |\d+(\.\d+)?( |–|\+))/,
          `${node.id} is not a numeric requirement box`,
        );
      assert.equal(
        lighting.nodes.filter((node) => node.lit && node.completed).length,
        0,
        "no completed course is lit",
      );
      assert.equal(lighting.rows.length > 0, true, "the route lists a course");
      for (const code of lighting.rows)
        assert.equal(litCodes.has(code), true, `${code} is lit`);
      for (const node of lighting.nodes.filter((item) => item.lit)) {
        assert.equal(
          node.root || litTargets.has(node.id),
          true,
          `${node.id} is joined to the root`,
        );
        if (node.connector)
          assert.equal(
            litSources.has(node.id),
            true,
            `${node.id} keeps a lit child`,
          );
      }
      for (const edge of lighting.edges.filter((item) => item.lit))
        assert.equal(
          litNodes.has(edge.target),
          true,
          `${edge.id} ends on a lit box`,
        );

      // The same rule with a completed course on the route: nothing completed is lit and no lit
      // connection touches it, while every listed course stays lit and joined to the root.
      await page.locator(".routebox .rbtn.on").click();
      await page.waitForFunction(
        () => document.querySelector(".route-panel.open") === null,
      );
      const routeCourse = page
        .locator(".react-flow__node .graph-course")
        .filter({ hasText: "DEMO.LAB.201" })
        .first();
      await routeCourse.getByRole("button", { name: "Complete" }).click();
      const dialog = page.getByRole("button", {
        name: "Add and complete",
        exact: true,
      });
      if (await dialog.count()) await dialog.click();
      await page.waitForFunction(
        () => document.querySelector(".dialog-panel") === null,
      );
      await page.locator(".routebox .rbtn").click();
      await page
        .locator(".route-panel.open .route-tag")
        .waitFor({ state: "visible" });
      await page.waitForFunction(() => {
        const panel = document.querySelector(".route-panel.open");
        return panel !== null && panel.querySelector(".route-spinner") === null;
      });
      await page.waitForFunction(() => {
        const litNode = document.querySelector(".react-flow__node.rt");
        const litEdge = document.querySelector(
          '.react-flow__edge g[style*="--dl"]',
        );
        return litNode !== null && litEdge !== null;
      });
      const afterCompletion = await readDrawing(page);
      const completedIds = new Set(
        afterCompletion.nodes
          .filter((node) => node.completed)
          .map((node) => node.id),
      );
      assert.equal(
        completedIds.size > 0,
        true,
        "the completed course is drawn",
      );
      assert.equal(
        afterCompletion.nodes.filter(
          (node) => node.lit && completedIds.has(node.id),
        ).length,
        0,
        "no completed course is lit",
      );
      assert.equal(
        afterCompletion.edges.filter(
          (edge) =>
            edge.lit &&
            (completedIds.has(edge.source) || completedIds.has(edge.target)),
        ).length,
        0,
        "no lit connection touches a completed course",
      );
      const afterLitTargets = new Set(
        afterCompletion.edges
          .filter((edge) => edge.lit)
          .map((edge) => edge.target),
      );
      const afterLitCodes = new Set(
        afterCompletion.nodes
          .filter((node) => node.lit)
          .map((node) => node.code)
          .filter((code) => code !== null),
      );
      assert.equal(
        afterCompletion.rows.length > 0,
        true,
        "the route lists a course",
      );
      for (const code of afterCompletion.rows)
        assert.equal(afterLitCodes.has(code), true, `${code} is lit`);
      for (const node of afterCompletion.nodes.filter((item) => item.lit))
        assert.equal(
          node.root || afterLitTargets.has(node.id),
          true,
          `${node.id} is joined to the root`,
        );

      // An opened course that is already completed lights nothing, not even the root.
      const rootCourse = page
        .locator(".react-flow__node .graph-course.root")
        .first();
      await rootCourse.getByRole("button", { name: "Complete" }).click();
      const rootDialog = page.getByRole("button", {
        name: "Add and complete",
        exact: true,
      });
      if (await rootDialog.count()) await rootDialog.click();
      await page.waitForFunction(
        () => document.querySelector(".dialog-panel") === null,
      );
      await page.locator(".routebox .rbtn").click();
      await page
        .locator(".route-panel.open .route-tag")
        .waitFor({ state: "visible" });
      await page.waitForFunction(() => {
        const panel = document.querySelector(".route-panel.open");
        return panel !== null && panel.querySelector(".route-spinner") === null;
      });
      await page.waitForFunction(() => {
        const panel = document.querySelector(".route-panel.open");
        const root = document.querySelector(
          ".react-flow__node .graph-course.root",
        );
        return (
          panel !== null &&
          panel.querySelector(".route-spinner") === null &&
          panel.querySelector(".route-tag")?.textContent?.trim() !== "" &&
          root !== null &&
          root.classList.contains("done")
        );
      });
      assert.equal(
        await page.locator(".react-flow__node.rt").count(),
        0,
        "an opened completed course lights nothing",
      );
      await page.locator(".routebox .rbtn.on").click();
      await page.waitForFunction(
        () => document.querySelector(".route-panel.open") === null,
      );
      await page.waitForFunction(() => {
        const button = document.querySelector(".routebox .rbtn");
        return (
          button !== null &&
          button.disabled === false &&
          !button.classList.contains("on")
        );
      });
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
      await browser.close();
    }
  },
);
