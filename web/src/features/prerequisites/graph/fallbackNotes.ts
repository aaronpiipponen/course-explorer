/** Academic-year labels for module versions drawn from another year. */

/** Return the label of one academic year from its start year to the following year. */
export function yearLabel(year: number): string {
  return `${year}–${year + 1}`;
}
