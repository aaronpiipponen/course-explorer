/** The empty-results sentence that names the filters currently narrowing a list. */
import type { DisplayLanguage } from "../state/types";
import { uiText, type UiTextKey } from "./wording";

/**
 * Return the sentence that names the narrowing filters, or null when no filter narrows the list.
 *
 * The filter names are the translated wording of each key, joined as a list of alternatives in the
 * display language.
 */
export function emptyResultsText(
  language: DisplayLanguage,
  keys: readonly UiTextKey[],
): string | null {
  if (keys.length === 0) return null;
  const names = keys.map((key) => uiText(language, key));
  const filters = new Intl.ListFormat(language, { type: "disjunction" }).format(
    names,
  );
  return uiText(
    language,
    "Nothing matches these settings. Consider changing {filters}.",
    { filters },
  );
}
