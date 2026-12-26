/**
 * Typed same-origin client for the public feedback definition, form report and submission.
 *
 * The request and report types are the generated ones.
 */
import type * as Generated from "./generated";
import { getJson, postJson } from "./http";
import type { DeepReadonly } from "./types";

/** The current ordered definition of the feedback form. */
export type FeedbackDefinition = DeepReadonly<Generated.FeedbackDefinition>;
/** The current definition beside the configured destination metadata and body bound. */
export type FeedbackFormReport = DeepReadonly<Generated.FeedbackFormReport>;
/** One submission: its answers, attachment carriers and explicit publication choice. */
export type FeedbackSubmissionRequest =
  DeepReadonly<Generated.FeedbackSubmissionRequest>;
/** One attachment carrier: its field, its display filename and its base64 content. */
export type FeedbackUploadCarrier =
  DeepReadonly<Generated.FeedbackUploadRequest>;
/** The narrow committed outcome of one accepted submission. */
export type FeedbackAcknowledgment =
  DeepReadonly<Generated.FeedbackAcknowledgment>;
/** One configured answer kind the form renders. */
export type FeedbackFieldDefinition = FeedbackDefinition["fields"][number];

/** Read the current ordered form definition and its configured destination metadata. */
export function readFeedbackForm(
  signal?: AbortSignal,
): Promise<FeedbackFormReport> {
  return getJson<FeedbackFormReport>("/api/feedback/definition", signal);
}

/** Submit one validated form with its explicit publication choice. */
export function submitFeedback(
  body: FeedbackSubmissionRequest,
  signal?: AbortSignal,
): Promise<FeedbackAcknowledgment> {
  return postJson<FeedbackAcknowledgment>("/api/feedback", body, signal);
}
