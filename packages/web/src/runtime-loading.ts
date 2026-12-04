/** Abort one caller without aborting work shared by other readers. */
export async function awaitOperation<T>(
  signal: AbortSignal,
  start: () => T | Promise<T>,
): Promise<T> {
  signal.throwIfAborted()
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(signal.reason)
    signal.addEventListener("abort", abort, { once: true })
    Promise.resolve()
      .then(() => {
        signal.throwIfAborted()
        return start()
      })
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", abort))
  })
}

/** A runtime-local bounded cache. Failures are retried on the next read. */
export function createReadCache(lifetime: AbortSignal, capacity = 128) {
  const entries = new Map<string, Promise<unknown>>()
  lifetime.addEventListener("abort", () => entries.clear(), { once: true })
  return {
    load<T>(key: string, read: () => T | Promise<T>, request?: AbortSignal) {
      const signal = request ? AbortSignal.any([lifetime, request]) : lifetime
      return awaitOperation(signal, () => {
        const cached = entries.get(key)
        if (cached) {
          entries.delete(key)
          entries.set(key, cached)
          return cached as Promise<T>
        }
        const loaded = Promise.resolve()
          .then(() => {
            lifetime.throwIfAborted()
            return read()
          })
          .catch((error) => {
            if (entries.get(key) === loaded) entries.delete(key)
            throw error
          })
        entries.set(key, loaded)
        if (entries.size > capacity) entries.delete(entries.keys().next().value!)
        return loaded
      })
    },
  }
}
