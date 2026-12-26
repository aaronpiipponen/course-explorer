/** The notice links that open Unplaced studies, shared by every menu that places into it. */
import { revealUnplacedStudies } from "../../features/structure/reveal";
import type { NoticeLink } from "../noticeContext";
import { uiText } from "../wording";

/** The link of a notice that reports an addition or move into Unplaced studies. */
export const unplacedLink: NoticeLink = {
  label: (language) => uiText(language, "Unplaced studies (notice)"),
  run: revealUnplacedStudies,
};

/** The link of a notice that reports a removal from Unplaced studies. */
export const unplacedRemovalLink: NoticeLink = {
  label: (language) => uiText(language, "Unplaced studies (removal notice)"),
  run: revealUnplacedStudies,
};
