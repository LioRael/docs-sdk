import assert from "node:assert/strict"
import test from "node:test"
import { definePersistenceAdapter } from "@docs-sdk-dev/core/context"
import { createRequestContextSnapshot } from "@docs-sdk-dev/web/context-bridge"

test(
  "aborted SSR snapshots stop waiting and cancel the adapter lifetime",
  { timeout: 2_000 },
  async () => {
    const request = new AbortController()
    let adapterSignal: AbortSignal | undefined
    const adapter = definePersistenceAdapter({
      id: "pending",
      read(_key, { signal }) {
        adapterSignal = signal
        return new Promise<string>(() => {})
      },
      write() {},
      remove() {},
    })
    const pending = createRequestContextSnapshot(
      {
        keys: [{ id: "accent", default: "blue", persistence: adapter.id }],
        grants: {},
      },
      { projectId: "cancelled-ssr", adapters: [adapter], signal: request.signal },
    )
    assert.equal(adapterSignal?.aborted, false)
    request.abort()
    await assert.rejects(pending, { name: "AbortError" })
    assert.equal(adapterSignal?.aborted, true)
  },
)
