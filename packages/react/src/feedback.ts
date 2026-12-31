import {
  FeedbackRetry,
  FeedbackRoot,
  FeedbackStatusRegion,
  FeedbackTrigger,
} from "./feedback-controls.js"

export {
  createFeedbackBehavior,
  type FeedbackHost,
  type FeedbackStatus,
} from "@docs-sdk-dev/web/feedback"

export const Feedback = {
  Root: FeedbackRoot,
  Trigger: FeedbackTrigger,
  Retry: FeedbackRetry,
  Status: FeedbackStatusRegion,
}
