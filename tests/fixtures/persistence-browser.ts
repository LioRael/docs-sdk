import {
  contextDimensionBindings,
  createBrowserContextBridge,
  type ContextSnapshot,
} from "@docs-sdk-dev/web/context-bridge"
import { createBrowserPersistence } from "@docs-sdk-dev/web/persistence"
import { createDimensionBehavior } from "@docs-sdk-dev/web/dimension"
import { preferenceContract, preferenceManifest } from "./persistence-context.ts"

const snapshot: ContextSnapshot = JSON.parse(
  document.getElementById("initial-context")!.textContent!,
)
const lifetime = new AbortController()
const persistence = createBrowserPersistence({
  projectId: document.body.dataset.project!,
  account: document.body.dataset.account || undefined,
  migrateLegacyContext: document.body.dataset.project === "a",
  legacyBasePath: document.body.dataset.project === "a" ? "/persistence/" : undefined,
  initial: snapshot.persistence,
  defer: true,
})
const page = preferenceManifest.documents.find(
  (page) => page.identity.dimensions.locale === document.body.dataset.edition,
)!
const dimensions = createDimensionBehavior(preferenceManifest, { persistence })
const session = createBrowserContextBridge(preferenceContract, {
  signal: lifetime.signal,
  persistence,
  bindings: contextDimensionBindings(
    preferenceContract,
    dimensions.runtime.registry.definitions(page.identity),
  ),
  edition: page.identity.dimensions,
  snapshot,
  defer: true,
})
const { root } = session
function renderDimensions() {
  for (const id of ["accent", "locale"]) {
    const current = dimensions.pickerChoices(page, id).find((choice) => choice.current)
    document.getElementById("dimension-" + id)!.textContent = current?.value ?? ""
  }
}
dimensions.subscribe(renderDimensions)
for (const control of document.querySelectorAll<HTMLButtonElement>("button[data-dimension]"))
  control.onclick = () => {
    const [key, value] = control.dataset.dimension!.split(":") as [string, string]
    dimensions.select(page, key, value, (route) => {
      location.assign("/persistence/" + document.body.dataset.project + "/guest" + route)
    })
  }
for (const { id } of preferenceContract.keys) {
  const output = document.getElementById(id)!
  output.dataset.hydrated = String(root.get(id))
  root.subscribe(id, (value) => {
    output.textContent = String(value)
  })
}
for (const control of document.querySelectorAll<HTMLButtonElement>("button[data-choice]")) {
  control.onclick = () => {
    const [key, value] = control.dataset.choice!.split(":") as [string, string | undefined]
    if (value === undefined) root.reset(key)
    else root.set(key, value)
  }
}

session.activate()
void persistence.restore().then(() => {
  renderDimensions()
  for (const { id } of preferenceContract.keys)
    document.getElementById(id)!.textContent = String(root.get(id))
  document.body.dataset.ready = "true"
})
document.getElementById("dispose")!.onclick = () => {
  lifetime.abort()
  dimensions.dispose()
  persistence.dispose()
}
