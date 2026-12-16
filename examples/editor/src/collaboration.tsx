import { Button } from "@ui-sdk/solid/button"
import { render } from "@solidjs/web"
import { buildSemanticIndex } from "@docs-sdk-dev/core"
import { createSemanticReader } from "@docs-sdk-dev/reader"
import { composeView, projectContent, type ContentTree } from "@docs-sdk-dev/core/content"
import { createEditSession, createMemoryContentStore } from "@docs-sdk-dev/core/edit"
import { collab, getVersion, receiveTransaction, sendableSteps } from "prosemirror-collab"
import { Step } from "prosemirror-transform"
import { mountEditor } from "./adapter.js"

const initial: ContentTree = {
  schemaVersion: 1,
  blocks: [
    {
      type: "paragraph",
      blockId: "notice",
      children: [{ type: "text", value: "The garden is open." }],
    },
  ],
}
const store = createMemoryContentStore((text) => text)
const article = await store.commit("article:notice", null, { format: "blocks", content: initial })
const element = (id: string) => document.getElementById(id)!
const peers = ["left", "right"].map((id) => {
  const session = createEditSession(article, store)
  const { view } = mountEditor(element(id), initial, (patch) => session.apply([patch]), undefined, [
    collab({ clientID: id }),
  ])
  return { session, view }
})

// The in-page authority accepts steps against a single version. ProseMirror rebases unconfirmed edits at each peer.
let confirmed = peers[0]!.view.state.doc
const log: { step: unknown; client: string | number }[] = []
function receive({ view }: (typeof peers)[number]) {
  const missing = log.slice(getVersion(view.state))
  if (missing.length)
    view.dispatch(
      receiveTransaction(
        view.state,
        missing.map((entry) => Step.fromJSON(view.state.schema, entry.step)),
        missing.map((entry) => entry.client),
      ),
    )
}
function sync() {
  for (const peer of peers) {
    receive(peer)
    const outgoing = sendableSteps(peer.view.state)
    if (!outgoing) continue
    if (outgoing.version !== log.length)
      throw new Error("Draft steps require the current authority version.")
    let candidate = confirmed
    for (const step of outgoing.steps) {
      const result = step.apply(candidate)
      if (!result.doc) throw new Error(result.failed ?? "Invalid edit")
      candidate = result.doc
    }
    confirmed = candidate
    log.push(
      ...outgoing.steps.map((step) => ({
        step: step.toJSON() as unknown,
        client: outgoing.clientID,
      })),
    )
  }
  peers.forEach(receive)
  element("status").textContent = "Both drafts synced"
}
async function publish() {
  sync()
  const saved = await peers[0]!.session.commit()
  store.publish(store.release()?.revision ?? null, { [article.id]: saved.revision })
  const publication = store.readPublished(article.id)
  if (publication?.value.format !== "blocks") throw new Error("Missing published article.")
  const { index } = buildSemanticIndex([], {
    digest: (text) => text,
    entities: [
      { id: article.id, type: "article", data: publication.value.content, provenance: [] },
    ],
  })
  const view = composeView(
    { id: "shared", document: article.id, context: {} },
    createSemanticReader(index),
  )
  element("published").innerHTML = projectContent(view.content).html
  element("status").textContent = "Published"
}

render(
  () => (
    <>
      <Button onClick={sync}>Sync drafts</Button>
      <Button onClick={publish}>Publish synced draft</Button>
    </>
  ),
  element("actions"),
)
