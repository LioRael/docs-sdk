import { setTimeout as delay } from "node:timers/promises"

/** Only for idempotent producer reads, including a Notion data-source query. */
export async function readHttpResponse(request: () => Promise<Response>, signal?: AbortSignal) {
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted()
    const response = await request()
    if (attempt === 2 || ![429, 502, 503, 504].includes(response.status)) return response
    const retry = response.headers.get("retry-after")
    const wait =
      retry === null
        ? 100 * 2 ** attempt
        : /^\d+$/.test(retry)
          ? Number(retry) * 1000
          : Math.max(0, Date.parse(retry) - Date.now())
    // Honor a longer upstream delay by handing the error back rather than retrying too soon.
    if (!Number.isFinite(wait) || wait > 2000) return response
    await response.body?.cancel()
    await delay(wait, undefined, { signal })
  }
}

export async function boundedBytes(
  response: Response,
  limit: number,
  tooLarge: () => Error,
  signal?: AbortSignal,
) {
  const reader = response.body!.getReader(),
    chunks: Uint8Array[] = []
  let size = 0
  const cancel = () => {
    void reader.cancel().catch(() => {})
  }
  signal?.addEventListener("abort", cancel, { once: true })
  try {
    for (;;) {
      signal?.throwIfAborted()
      const { done, value } = await reader.read()
      signal?.throwIfAborted()
      if (done) break
      size += value.length
      if (size > limit) {
        cancel()
        throw tooLarge()
      }
      chunks.push(value)
    }
    return Buffer.concat(chunks, size)
  } finally {
    signal?.removeEventListener("abort", cancel)
    reader.releaseLock()
  }
}
