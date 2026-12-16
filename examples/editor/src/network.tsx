import { render } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import { collab, getVersion, receiveTransaction, sendableSteps } from "prosemirror-collab"
import { Plugin } from "prosemirror-state"
import { Step } from "prosemirror-transform"
import { isContentTree, type ContentTree } from "@docs-sdk-dev/core/content"
import { createEditSession, createMemoryContentStore } from "@docs-sdk-dev/core/edit"
import { editorDocument, mountEditor, portableDocument } from "./adapter.js"

type Snapshot = { epoch: string; version: number; content: ContentTree }
type PendingDraft = Snapshot & { schemaVersion?: 1; client: string; steps: unknown[] }
const storageKey = "docs-sdk:network-draft:" + location.pathname
const historyKey = "docsSdkNetworkDraftClient"

function applySteps(doc: ReturnType<typeof editorDocument>, steps: readonly Step[]) {
  for (const step of steps) {
    const next = step.apply(doc).doc
    if (!next) throw new Error("A draft step could not be applied.")
    doc = next
  }
  return doc
}

function pendingDraft(): PendingDraft | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null") as PendingDraft | null
    if (
      !saved ||
      (saved.schemaVersion !== undefined && saved.schemaVersion !== 1) ||
      typeof saved.epoch !== "string" ||
      !Number.isSafeInteger(saved.version) ||
      saved.version < 0 ||
      typeof saved.client !== "string" ||
      !saved.client ||
      !Array.isArray(saved.steps) ||
      !saved.steps.length ||
      !isContentTree(saved.content)
    )
      return
    const [navigation] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[]
    // Opener-created tabs can copy session storage. The current navigation entry owns the new checkpoint.
    const legacyReload = saved.schemaVersion === undefined && navigation?.type === "reload"
    if (history.state?.[historyKey] !== saved.client && !legacyReload) {
      if (saved.schemaVersion === undefined && window.opener) sessionStorage.removeItem(storageKey)
      return
    }
    const doc = editorDocument(saved.content)
    const result = applySteps(
      doc,
      saved.steps.map((step) => Step.fromJSON(doc.type.schema, step)),
    )
    result.check()
    portableDocument(result)
    return saved
  } catch {
    return
  }
}

const status = document.querySelector<HTMLOutputElement>("#status")!
const pending = pendingDraft()
const { epoch, version, content }: Snapshot =
  pending ??
  (await fetch("/draft").then((response) => {
    if (!response.ok) throw new Error("Unable to open the shared draft.")
    return response.json() as Promise<Snapshot>
  }))
let confirmed = editorDocument(content)
const store = createMemoryContentStore((text) => text)
const base = await store.commit("article:notice", null, { format: "blocks", content })
const session = createEditSession(base, store)
const client =
  pending?.client ??
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("")
const checkpoint = new Plugin({
  view: () => ({
    update(view, previous) {
      if (view.state.doc === previous.doc && getVersion(view.state) === getVersion(previous)) return
      try {
        const outgoing = sendableSteps(view.state)
        if (!outgoing) sessionStorage.removeItem(storageKey)
        else {
          if (history.state?.[historyKey] !== client)
            history.replaceState({ ...history.state, [historyKey]: client }, "")
          sessionStorage.setItem(
            storageKey,
            JSON.stringify({
              schemaVersion: 1,
              epoch,
              client,
              version: outgoing.version,
              content: portableDocument(confirmed),
              steps: outgoing.steps.map((step): unknown => step.toJSON()),
            } satisfies PendingDraft),
          )
        }
      } catch {
        status.value = "Local edits could not be saved in this tab."
      }
    },
  }),
})
const { view } = mountEditor(
  document.querySelector("#editor")!,
  content,
  (patch) => {
    session.apply([patch])
    status.value = "Edited locally"
  },
  undefined,
  [collab({ clientID: client, version }), checkpoint],
)
if (pending) {
  const restore = view.state.tr
  for (const step of pending.steps) restore.step(Step.fromJSON(view.state.schema, step))
  view.dispatch(restore)
}
status.value = pending ? "Recovered local edits" : "Ready"

async function syncDraft() {
  status.value = "Syncing"
  try {
    do {
      const outgoing = sendableSteps(view.state)
      const response = await fetch("/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          epoch,
          version: getVersion(view.state),
          client,
          steps: outgoing?.steps.map((step): unknown => step.toJSON()) ?? [],
        }),
      })
      if (response.status === 409)
        throw new Error("The server restarted. Keep a copy of your local changes before reopening.")
      if (!response.ok) throw new Error("Draft update failed.")
      const entries = (await response.json()) as { client: string; step: unknown }[]
      if (entries.length) {
        const steps = entries.map((entry) => Step.fromJSON(view.state.schema, entry.step))
        const next = applySteps(confirmed, steps)
        const transaction = receiveTransaction(
          view.state,
          steps,
          entries.map((entry) => entry.client),
        )
        confirmed = next
        view.dispatch(transaction)
      }
    } while (sendableSteps(view.state))
    await session.commit()
    status.value = "Synced"
  } catch (error) {
    status.value = error instanceof Error ? error.message : "Draft update failed."
  }
}

render(
  () => (
    <Button onClick={syncDraft} pendingAnnouncement="Syncing draft">
      Sync draft
    </Button>
  ),
  document.querySelector("#sync")!,
)
