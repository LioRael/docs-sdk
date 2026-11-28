import { render } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import { collab, getVersion, receiveTransaction, sendableSteps } from "prosemirror-collab"
import { Step } from "prosemirror-transform"
import { createEditSession, createMemoryContentStore } from "@docs-sdk-dev/core/edit"
import { mountEditor } from "./adapter.js"

const status = document.querySelector<HTMLOutputElement>("#status")!
const snapshot = await fetch("/draft")
if (!snapshot.ok) throw new Error("Unable to open the shared draft.")
const { epoch, version, content } = await snapshot.json()
const store = createMemoryContentStore(text => text)
const base = await store.commit("article:notice", null, { format: "blocks", content })
const session = createEditSession(base, store)
const client = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("")
const { view } = mountEditor(document.querySelector("#editor")!, content, patch => {
  session.apply([patch])
  status.value = "Edited locally"
}, undefined, [collab({ clientID: client, version })])
status.value = "Ready"

async function syncDraft() {
  status.value = "Syncing"
  try {
    do {
      const outgoing = sendableSteps(view.state)
      const response = await fetch("/draft", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ epoch, version: getVersion(view.state), client, steps: outgoing?.steps.map(step => step.toJSON()) ?? [] }) })
      if (response.status === 409) throw new Error("The server restarted. Keep a copy of your local changes before reopening.")
      if (!response.ok) throw new Error("Draft update failed.")
      const entries: { client: string; step: unknown }[] = await response.json()
      if (entries.length) view.dispatch(receiveTransaction(view.state,
        entries.map(entry => Step.fromJSON(view.state.schema, entry.step)), entries.map(entry => entry.client)))
    } while (sendableSteps(view.state))
    await session.commit()
    status.value = "Synced"
  } catch (error) {
    status.value = error instanceof Error ? error.message : "Draft update failed."
  }
}

render(() => <Button onClick={syncDraft} pendingAnnouncement="Syncing draft">Sync draft</Button>, document.querySelector("#sync")!)
