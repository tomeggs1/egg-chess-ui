import { useMutation } from "@tanstack/react-query";
import { submitFeedback, type SubmitFeedbackRequest } from "../api/feedback";

// No query to invalidate — feedback isn't read back anywhere in the app yet
// (an admin page would be its own, separate read path).
export function useSubmitFeedback() {
  return useMutation<void, Error, SubmitFeedbackRequest>({
    mutationFn: (request) => submitFeedback(request),
  });
}
