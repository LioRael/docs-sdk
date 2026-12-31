/** Submission state for a feedback control. */
type FeedbackStatus = "idle" | "pending" | "sent" | "error"

/**
 * Submit one answer at a time. Retry checks the current choices again.
 * Aborting the host lifetime silences pending completions.
 */
function createFeedbackBehavior<T extends string>(host: {
  once?: boolean
  signal?: AbortSignal
  allowed(value: T): boolean
  submit(value: T): Promise<void> | void
  onSent?(value: T): void
}) {
  let status: FeedbackStatus = "idle"
  let answer: T | undefined
  const listeners = new Set<() => void>()
  function update(next: FeedbackStatus) {
    status = next
    for (const listener of listeners) {
      listener()
    }
  }
  const available = (value: T) =>
    !host.signal?.aborted &&
    status !== "pending" &&
    !(host.once && status === "sent") &&
    host.allowed(value)
  const canRetry = () => status === "error" && answer !== undefined && available(answer)
  async function send(value: T) {
    if (!available(value)) {
      return false
    }
    answer = value
    const sent = host.onSent
    update("pending")
    try {
      if (host.signal?.aborted) {
        return false
      }
      await host.submit(value)
    } catch {
      if (!host.signal?.aborted) {
        update("error")
      }
      return false
    }
    if (host.signal?.aborted) {
      return false
    }
    update("sent")
    sent?.(value)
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

export { createFeedbackBehavior, type FeedbackStatus }
