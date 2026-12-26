/** Element translation read shared by the structure reflow and the drawer anchor. */
/** Return the current translation of one element, or zero when it has none. */
export function elementTranslation(element: HTMLElement): {
  left: number;
  top: number;
} {
  const value = getComputedStyle(element).transform;
  if (value === "none" || value === "") return { left: 0, top: 0 };
  const matrix = new DOMMatrixReadOnly(value);
  return { left: matrix.m41, top: matrix.m42 };
}
