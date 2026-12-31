import assert from "node:assert/strict"
import test from "node:test"
import { createCopyPrimitive } from "@docs-sdk-dev/web/copy-primitive"
import { createFeedbackBehavior } from "@docs-sdk-dev/web/feedback-state"
import { observeReadingProgress } from "@docs-sdk-dev/web/reading-observer"
import { splitTextRanges } from "@docs-sdk-dev/web/text-ranges"

test("copy invalidates older writes when the text changes or the button is disabled", async () => {
  const copy = createCopyPrimitive("example-copy")
  const writes: string[] = []
  let successes = 0
  const options = {
    id: "copy",
    text: "one",
    copied: "Done",
    failed: "Denied",
    async write(text: string) {
      writes.push(text)
      if (text === "two") throw Error("denied")
    },
    onCopied() {
      successes++
    },
  }
  const button = copy(options)
  const stale = button.api.copy()
  button.setOptions({ ...options, text: "two" })
  await button.api.copy()
  await stale
  assert.equal(button.get().status, "failed")
  assert.equal(successes, 0)
  button.setOptions({ ...options, disabled: true })
  await button.api.copy()
  assert.equal(button.get().status, "idle")
  assert.deepEqual(writes, ["one", "two"])
  button.setOptions(options)
  await button.api.copy()
  assert.equal(button.get().status, "copied")
  const pending = button.api.copy()
  button.destroy()
  await pending
  assert.equal(successes, 1)
})

test("disposal silences feedback and prevents a second submission", async () => {
  const lifetime = new AbortController()
  const states: string[] = []
  let published = false
  const feedback = createFeedbackBehavior({
    signal: lifetime.signal,
    allowed: () => true,
    submit() {},
    onSent() {
      published = true
    },
  })
  feedback.subscribe(() => states.push(feedback.status()))
  const result = feedback.send("helpful")
  lifetime.abort()
  assert.equal(await result, false)
  assert.equal(await feedback.send("other"), false)
  assert.equal(published, false)
  assert.deepEqual(states, ["pending"])
})

test("the last scroll ratio survives detaching a pane before its idle save", () => {
  const lifetime = new AbortController()
  const writes: string[] = []
  const win = Object.assign(new EventTarget(), {
    document: {},
    setTimeout,
    clearTimeout,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    sessionStorage: {
      getItem: () => JSON.stringify({ ratio: 0.25 }),
      setItem(key: string, value: string) {
        assert.equal(key, "book")
        writes.push(value)
      },
    },
  })
  const ownerDocument = { defaultView: win }
  const viewport = Object.assign(new EventTarget(), {
    ownerDocument,
    contains: () => true,
    clientTop: 0,
    clientHeight: 100,
    scrollHeight: 500,
    scrollTop: 0,
    getBoundingClientRect: () => ({ top: 0 }),
  })
  const article = {
    ownerDocument,
    isConnected: true,
    getClientRects: () => [{}],
    getBoundingClientRect: () => ({ height: 500, top: -viewport.scrollTop }),
  }
  const progress: number[] = []
  observeReadingProgress(article as unknown as HTMLElement, (value) => progress.push(value), {
    signal: lifetime.signal,
    viewport: viewport as unknown as HTMLElement,
    bookmark: { key: "book", selector: "p" },
  })
  assert.deepEqual(progress, [25])
  viewport.scrollTop = 200
  viewport.dispatchEvent(new Event("scroll"))
  assert.equal(writes.length, 0)
  article.isConnected = false
  lifetime.abort()
  assert.deepEqual(writes, [JSON.stringify({ ratio: 0.5 })])
})

test("range offsets are absolute UTF-16 indices and preserve overlapping annotations", () => {
  const first = { start: 0, length: 5 }
  const second = { start: 4, length: 12 }
  const ranges = [second, first, { start: 3, length: 0 }]
  assert.deepEqual(splitTextRanges(2, "🌊ab".length, ranges), [
    { start: 2, end: 4, ranges: [first] },
    { start: 4, end: 5, ranges: [second, first] },
    { start: 5, end: 6, ranges: [second] },
  ])
  assert.deepEqual(splitTextRanges(2, 0, ranges), [])
})
