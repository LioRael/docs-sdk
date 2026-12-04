import type { DocumentationClientEvents } from "@docs-sdk-dev/core/events"

export type FeedbackStatus = "idle" | "pending" | "sent" | "error"
export interface FeedbackHost {
  allowed(value: string): boolean
  events?: DocumentationClientEvents
  submit(value: string): Promise<void> | void
}

export function createFeedbackBehavior(host: FeedbackHost) {
  let status: FeedbackStatus = "idle"
  const listeners = new Set<() => void>()
  function update(next: FeedbackStatus) {
    status = next
    for (const listener of listeners) listener()
  }
  const available = (value: string) => status !== "pending" && host.allowed(value)
  return {
    status: () => status,
    available,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    async send(value: string) {
      if (!available(value)) return false
      const events = host.events
      update("pending")
      try {
        await host.submit(value)
      } catch {
        update("error")
        return false
      }
      update("sent")
      if (events?.visibility === "public" && host.events?.visibility === "public") {
        const subject = events.subject?.()
        void events.channel.emit("feedback.submitted", subject ? { subject } : {}, events)
      }
      return true
    },
  }
}
