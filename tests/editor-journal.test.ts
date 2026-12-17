import assert from "node:assert/strict"
import { fork } from "node:child_process"
import { once } from "node:events"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { buildSemanticIndex } from "@docs-sdk-dev/core"
import { createSemanticReader } from "@docs-sdk-dev/reader"
import {
  composeView,
  parseContentMdx,
  projectContent,
  type ContentTree,
} from "@docs-sdk-dev/core/content"
import { createMemoryContentStore } from "@docs-sdk-dev/core/edit"
import { openStepJournal } from "../examples/editor/src/step-journal.ts"

test(
  "editor hosts recover committed steps after a lost reply and serialize competing writes",
  { timeout: 60000 },
  async (t) => {
    const dir = await mkdtemp(join(tmpdir(), "editor-room-"))
    const stops: (() => Promise<void>)[] = []
    t.after(async () => {
      await Promise.all(stops.map((stop) => stop()))
      await rm(dir, { recursive: true, force: true })
    })
    async function start() {
      const child = fork("tests/fixtures/editor-room-server.mjs", [], {
        execArgv: ["--experimental-sqlite"],
        env: { ...process.env, DOCS_EDITOR_DRAFT_DB: join(dir, "room.db") },
        stdio: ["ignore", "ignore", "inherit", "ipc"],
      })
      const exited = once(child, "exit")
      const stop = async () => {
        child.kill("SIGKILL")
        await exited
      }
      stops.push(stop)
      const url = await Promise.race([
        once(child, "message").then(([url]) => String(url)),
        exited.then(() => {
          throw new Error("Editor host exited during startup")
        }),
      ])
      return { url, stop }
    }
    const parsed = parseContentMdx("<Callout>\n\nAsk at reception.\n\n</Callout>", {
      file: "visitor.mdx",
    })
    const seed: ContentTree = {
      schemaVersion: 1,
      parameters: { audience: { type: "string", default: "visitor" } },
      blocks: [
        {
          type: "paragraph",
          blockId: "notice",
          children: [{ type: "text", value: "The garden is open." }],
        },
        ...parsed.content.blocks,
      ],
    }
    const journal = await openStepJournal(join(dir, "room.db"), seed)
    journal.close()
    const first = await start()
    const state = async (url: string) =>
      (await fetch(url)).json() as Promise<{
        epoch: string
        version: number
        content: ContentTree & { blocks: { children: { value: string }[] }[] }
      }>
    const { epoch, content } = await state(first.url)
    assert.deepEqual(content, seed)
    const batch = (version: number, client: string) => ({
      epoch,
      version,
      client,
      steps: [
        {
          stepType: "replace",
          from: 1,
          to: 1,
          slice: { content: [{ type: "text", text: client }] },
        },
      ],
    })
    const post = (url: string, body: ReturnType<typeof batch>) =>
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
    const initial = batch(0, "first")
    const reply = await post(first.url, initial)
    assert.equal(reply.status, 200)
    await reply.body!.cancel()
    await first.stop()
    const [left, right] = await Promise.all([start(), start()])
    const retry = await post(left.url, initial)
    assert.deepEqual(await retry.json(), [{ client: initial.client, step: initial.steps[0] }])
    const a = batch(1, "left"),
      b = batch(1, "right")
    const responses = await Promise.all([post(left.url, a), post(right.url, b)])
    const [accepted, competing] = await Promise.all(
      responses.map((response) => response.json() as Promise<{ client: string }[]>),
    )
    assert.deepEqual(competing, accepted)
    assert.equal(accepted.length, 1)
    assert.ok(["left", "right"].includes(accepted[0].client))
    const loser = accepted[0].client === "left" ? b : a
    assert.equal((await post(right.url, { ...loser, version: 2 })).status, 200)
    const final = await state(left.url)
    assert.deepEqual(final, await state(right.url))
    assert.equal(final.epoch, epoch)
    assert.equal(final.version, 3)
    assert.deepEqual(final.content.parameters, seed.parameters)
    assert.deepEqual(final.content.blocks.slice(1), parsed.content.blocks)
    const store = createMemoryContentStore((text) => text)
    const article = await store.commit("article:notice", null, {
      format: "blocks",
      content: final.content,
    })
    store.publish(null, { [article.id]: article.revision })
    const value = store.readPublished(article.id)!.value
    assert.ok(value.format === "blocks")
    const { index } = buildSemanticIndex([], {
      digest: (text) => text,
      entities: [{ id: article.id, type: "article", data: value.content, provenance: [] }],
    })
    const published = composeView(
      { id: "kiosk", document: article.id, context: {}, arguments: { audience: "staff" } },
      createSemanticReader(index),
    )
    assert.deepEqual(projectContent(published.content).losses, parsed.losses)
    assert.equal(final.content.blocks[0].blockId, "notice")
    assert.equal(
      final.content.blocks[0].children[0].value,
      loser.client + accepted[0].client + "firstThe garden is open.",
    )
  },
)
