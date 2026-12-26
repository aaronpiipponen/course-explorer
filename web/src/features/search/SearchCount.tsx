/** One localized result count shared by the desktop head and the phone secondary row. */

/**
 * Return the result count as the shared slash mark, bold numeral and the caller's noun.
 *
 * The caller supplies the noun, because the two search sides count courses and modules alike.
 */
export function SearchCount({ count, noun }: { count: number; noun: string }) {
  return (
    <>
      // <b>{count}</b> {noun}
    </>
  );
}
