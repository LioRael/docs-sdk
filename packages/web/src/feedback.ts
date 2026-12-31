import { createFeedbackBehavior as createFeedback } from "./feedback-state.js"
export type { FeedbackStatus } from "./feedback-state.js"
import type { DocumentationClientEvents } from "@docs-sdk-dev/core/events"

export interface FeedbackHost {
  /** Lock the answer after a successful submission. Failed attempts remain retryable. */
  once?: boolean
  allowed(value: string): boolean
  events?: DocumentationClientEvents
  submit(value: string): Promise<void> | void
}

export function createFeedbackBehavior(host: FeedbackHost) {
  return createFeedback<string>({
    get once() {
      return host.once
    },
    allowed: (value) => host.allowed(value),
    submit: (value) => host.submit(value),
    get onSent() {
      // Keep the original event context, but recheck visibility after persistence.
      const events = host.events
      return () => {
        if (events?.visibility !== "public" || host.events?.visibility !== "public") return
        const subject = events.subject?.()
        void events.channel.emit("feedback.submitted", subject ? { subject } : {}, events)
      }
    },
  })
}
