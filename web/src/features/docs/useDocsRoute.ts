/** Path and heading reader for the documentation pages, with one history write for the shell. */
import { useEffect, useState } from "react";
import { docsPageAt } from "../../../tools/wiki/address.mjs";
import { isDocsPageId, type DocsPageId } from "./registry";

/** The open documentation page and its decoded heading, when the address carries one. */
export type DocsRoute = { pageId: DocsPageId; heading: string | null };

const subscribers = new Set<() => void>();

function readRoute(): DocsRoute {
  const pageId = docsPageAt(location.pathname);
  if (pageId === null || !isDocsPageId(pageId))
    throw new Error("Unknown documentation page");
  const fragment = location.hash.slice(1);
  return { pageId, heading: fragment ? decodeURIComponent(fragment) : null };
}

/** Open one documentation address in this tab and notify the mounted reader. */
export function openDocsAddress(address: string): void {
  if (address === location.pathname + location.hash) return;
  history.pushState({}, "", address);
  for (const notify of subscribers) notify();
}

/** Return the open documentation page and heading. */
export function useDocsRoute(): DocsRoute {
  const [route, setRoute] = useState<DocsRoute>(readRoute);
  useEffect(() => {
    const update = () => {
      // A history traversal can leave the docs path before the shell unmounts, and the docs
      // reader has no page to show there.
      if (docsPageAt(location.pathname) === null) return;
      setRoute(readRoute());
    };
    subscribers.add(update);
    window.addEventListener("popstate", update);
    window.addEventListener("hashchange", update);
    return () => {
      subscribers.delete(update);
      window.removeEventListener("popstate", update);
      window.removeEventListener("hashchange", update);
    };
  }, []);
  return route;
}
