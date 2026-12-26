/** Mount the structure session's holder writer while an imported profile's holder map is unknown. */
import { useProfileSelector } from "../../state/useProfileSelector";
import { useStructureSession } from "./useStructureSession";

/** Render nothing while the structure session computes the imported profile's course holders. */
function Rebuild() {
  useStructureSession({ notify: () => {} });
  return null;
}

/** Render the holder rebuild while the open profile's holder map is unknown and no plan waits. */
export function CourseHoldersRebuild() {
  const { value: unknown } = useProfileSelector(
    (state) =>
      state.structure.courseHolders === null &&
      state.pendingPlanImport === null,
  );
  return unknown ? <Rebuild /> : null;
}
