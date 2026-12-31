import type { DocumentationClientEvents } from "@docs-sdk-dev/core/events"

export type FeedbackStatus = "idle" | "pending" | "sent" | "error"
export interface FeedbackHost {
  /** Lock the answer after a successful submission. Failed attempts remain retryable. */
  once?: boolean
  allowed(value: string): boolean
  events?: DocumentationClientEvents
  submit(value: string): Promise<void> | void
}

export function createFeedbackBehavior(host: FeedbackHost) {
  let status: FeedbackStatus = "idle"
  let answer: string | undefined
  const listeners = new Set<() => void>()
  function update(next: FeedbackStatus) {
    status = next
    for (const listener of listeners) listener()
  }
  const available = (value: string) =>
    status !== "pending" && !(host.once && status === "sent") && host.allowed(value)
  const canRetry = () => status === "error" && answer !== undefined && available(answer)
  async function send(value: string) {
    if (!available(value)) return false
    answer = value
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
  }
  return {
    status: () => status,
    available,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    send,
    answer: () => answer,
    canRetry,
    retry: () =>
      status === "error" && answer !== undefined ? send(answer) : Promise.resolve(false),
  }
}
