/**
 * Prepare the plan link of the open profile ahead of the click, so the copy runs inside the user
 * gesture the textarea copy needs on a phone.
 */
import { useEffect, useState } from "react";
import { readCachedPlanKeys } from "../../shared/course/catalogue";
import type { Profile } from "../../state/types";
import {
  decodePlanKeys,
  encodePlanLink,
  planLinkAddress,
} from "../../state/planLink";
import { useReadCache } from "../../app/useReadCache";

/** One prepared payload and link, or the failure that stopped them. */
type PlanLinkState = {
  payload: string | null;
  link: string | null;
  error: Error | null;
};

const EMPTY: PlanLinkState = { payload: null, link: null, error: null };

function asError(caught: unknown): Error {
  return caught instanceof Error ? caught : new Error(String(caught));
}

/**
 * Return the plan payload and link of `profile` while `enabled`, and compute nothing otherwise.
 *
 * A newer profile starts a new calculation and drops a result that arrives after it, and an
 * unmount drops its own.
 */
export function usePlanLink(profile: Profile, enabled: boolean): PlanLinkState {
  const cache = useReadCache();
  const [state, setState] = useState<PlanLinkState>(EMPTY);
  useEffect(() => {
    if (!enabled) {
      setState(EMPTY);
      return;
    }
    let current = true;
    setState(EMPTY);
    void readCachedPlanKeys(cache)
      .then((report) => encodePlanLink(profile, decodePlanKeys(report.keys)))
      .then(
        (payload) => {
          if (current)
            setState({
              payload,
              link: planLinkAddress(payload),
              error: null,
            });
        },
        (caught) => {
          if (current)
            setState({ payload: null, link: null, error: asError(caught) });
        },
      );
    return () => {
      current = false;
    };
  }, [cache, profile, enabled]);
  return state;
}
