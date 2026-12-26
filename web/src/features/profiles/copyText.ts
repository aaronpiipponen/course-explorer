/**
 * Copy one text value through the selection path that works on a plain HTTP origin.
 *
 * The text is selected in a temporary readonly textarea appended to the caller's host, so the copy
 * command reaches the user gesture, and the element, the focus and the earlier selection are
 * restored before the result is returned.
 */
export function copyTextToClipboard(text: string, host: HTMLElement): boolean {
  const opener =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
  const selection = document.getSelection();
  const previous = selection
    ? Array.from({ length: selection.rangeCount }, (_, index) =>
        selection.getRangeAt(index),
      )
    : [];
  const hold = document.createElement("textarea");
  hold.className = "profile-snippet-hold";
  hold.setAttribute("readonly", "");
  hold.value = text;
  host.append(hold);
  hold.select();
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  hold.remove();
  selection?.removeAllRanges();
  previous.forEach((range) => selection?.addRange(range));
  opener?.focus();
  return copied;
}
