import { api } from "./client";

// Mirrors FeedbackType on the service.
export type FeedbackType = "bug" | "suggestion" | "compliment";

// Mirrors SubmitFeedbackRequest. page/userAgent/gameId are auto-captured by
// the caller, not typed by the player — the service only keeps them for a
// "bug" report (see FeedbackService), but it's the server's call to make,
// not this client's, so they're always sent when known.
export interface SubmitFeedbackRequest {
  type: FeedbackType;
  message: string;
  page?: string;
  userAgent?: string;
  gameId?: number;
}

export function submitFeedback(request: SubmitFeedbackRequest): Promise<void> {
  return api.post<void>("/api/feedback", request);
}
