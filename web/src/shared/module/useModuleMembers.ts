/**
 * One lazy structure read of a module's member courses, shared by every module row.
 *
 * The read starts when the caller begins it and answers from the structure report the read returns,
 * so no browser code decides membership. A failed read keeps its error and waits for the next begin,
 * and the read aborts when its row unmounts.
 */
import { useEffect, useRef, useState } from "react";
import type {
  CourseSummary,
  ModuleSummary,
  StudyStructureReport,
} from "../../api/types";
import { useReadCache } from "../../app/useReadCache";
import { reportCourses } from "../../features/structure/model";
import { readCachedStudyStructures } from "../../features/structure/structureReads";

/** The member list one row holds, from its idle state through its one read to its settled rows. */
type MemberRead = {
  status: "idle" | "loading" | "ready";
  members: readonly CourseSummary[];
  error: Error | null;
};

const IDLE_MEMBERS: MemberRead = { status: "idle", members: [], error: null };

/** Resolve the report's member identities into course cards in the order the report names them. */
function memberCourses(
  report: StudyStructureReport,
  groupId: string,
): CourseSummary[] {
  const cards = reportCourses(report);
  return report.member_group_ids.map((id) => {
    const course = cards.get(id);
    if (!course)
      throw new Error(
        `The structure report of module ${groupId} has no course card for ${id}`,
      );
    return course;
  });
}

/**
 * Return the member courses of one module and the begin that reads them.
 *
 * `begin` reads only while the status is idle and no read is in flight, so a failure resets the
 * status to idle and the next begin retries. `membersDisabled` is true until a read has settled with
 * its rows, and `error` is the failed read's error.
 */
export function useModuleMembers(module: ModuleSummary): {
  members: readonly CourseSummary[];
  membersDisabled: boolean;
  error: Error | null;
  begin(): void;
} {
  const cache = useReadCache();
  const [memberRead, setMemberRead] = useState<MemberRead>(IDLE_MEMBERS);
  const inFlight = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      inFlight.current?.abort();
      inFlight.current = null;
    },
    [],
  );
  const begin = () => {
    if (memberRead.status !== "idle" || inFlight.current) return;
    const controller = new AbortController();
    inFlight.current = controller;
    setMemberRead({ status: "loading", members: [], error: null });
    void (async () => {
      try {
        const read = await readCachedStudyStructures(
          cache,
          [module.group_id],
          { [module.group_id]: module.source_version_id },
          true,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        const report = read.reports[module.group_id];
        const members = report ? memberCourses(report, module.group_id) : [];
        if (inFlight.current === controller) inFlight.current = null;
        setMemberRead({ status: "ready", members, error: null });
      } catch (caught) {
        if (controller.signal.aborted) return;
        if (inFlight.current === controller) inFlight.current = null;
        setMemberRead({
          status: "idle",
          members: [],
          error: caught instanceof Error ? caught : new Error(String(caught)),
        });
      }
    })();
  };
  return {
    members: memberRead.members,
    membersDisabled: memberRead.status !== "ready",
    error: memberRead.error,
    begin,
  };
}
