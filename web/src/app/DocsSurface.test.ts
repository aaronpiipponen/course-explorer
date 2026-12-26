/** Rendered proof that the docs surface keeps the server page while the docs chunk loads. */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DocsSurface } from "./DocsSurface";

const docs = vi.hoisted(() => {
  let release!: () => void;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { ready, release };
});

vi.mock("../features/docs/DocsShell", async () => {
  await docs.ready;
  return { DocsShell: () => createElement("p", null, "Interactive docs") };
});

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe("docs surface", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("keeps the server page until the docs shell is ready", async () => {
    await act(async () => {
      root.render(
        createElement(DocsSurface, {
          servedPage: createElement("p", { id: "static-docs" }, "Static docs"),
          returnToApp: () => undefined,
        }),
      );
    });
    expect(container.querySelector("#static-docs")).not.toBeNull();
    expect(container.textContent).not.toContain("Interactive docs");

    await act(async () => {
      docs.release();
      await docs.ready;
    });
    expect(container.textContent).toContain("Interactive docs");

    // A later mount draws the interactive docs on the first frame.
    act(() => root.unmount());
    root = createRoot(container);
    act(() =>
      root.render(
        createElement(DocsSurface, {
          servedPage: createElement("p", { id: "static-docs" }, "Static docs"),
          returnToApp: () => undefined,
        }),
      ),
    );
    expect(container.querySelector("#static-docs")).toBeNull();
    expect(container.textContent).toContain("Interactive docs");
  });
});
