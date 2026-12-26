/**
 * The reader of a plan link in the address and the confirmation it opens.
 *
 * A link is read on mount and on every hash change, the fragment leaves the address at once, and
 * the payload it carries waits in the shared plan dialogs.
 */
import { useEffect, useState } from "react";
import { readPlanFragment } from "../../state/planLink";
import { PlanPayloadDialogs, type PlanPayload } from "./PlanPayloadDialogs";

/** Read a plan link from the address and confirm the profile it carries. */
export function PlanLinkImport() {
  const [payload, setPayload] = useState<PlanPayload | null>(null);
  useEffect(() => {
    const read = () => {
      const text = readPlanFragment(window.location.hash);
      if (text === null) return;
      // The plan belongs in the address only until this reader takes it.
      history.replaceState(
        history.state,
        "",
        `${window.location.pathname}${window.location.search}`,
      );
      setPayload({ text });
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  return (
    <PlanPayloadDialogs payload={payload} onClose={() => setPayload(null)} />
  );
}
