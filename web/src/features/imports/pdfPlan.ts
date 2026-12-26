/**
 * The Sisu plan PDF reader that supplies the print's positioned rows to the shared resolve step.
 *
 * The reader decodes the print's positioned text into ordered rows. The shared resolve step
 * composes and matches them against the served official structures. It reads no catalogue and no
 * structure report.
 */
import { cancellationError } from "../../app/cachedRead";
import { readSisuPdf } from "./pdf";
import type { SisuPdfRow } from "./pdfRows";

/** The positioned rows one supported Sisu plan PDF print carries. */
export type ExtractedPdfRows = { rows: readonly SisuPdfRow[] };

/** Read one supported Sisu plan PDF into its positioned plan rows. */
export async function readSisuPdfPlan(
  file: File,
  signal: AbortSignal,
): Promise<ExtractedPdfRows> {
  const rows = await readSisuPdf(file, signal);
  if (signal.aborted) throw cancellationError(signal);
  return { rows };
}
