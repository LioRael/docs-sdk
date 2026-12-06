import {
  createDocumentStateStore,
  type ContextController,
  type ContextScope,
} from "@docs-sdk-dev/core/context"
import {
  isComputeArguments,
  isDocumentStateDerivations,
  type Arguments,
  type DocumentStateDerivations,
  record,
  type DocumentInputs,
  type DocumentValueReference,
} from "@docs-sdk-dev/reader/content-schema"
import type { IslandContext } from "./context-bridge.js"
import { selectBindingValue } from "./island-adapter.js"

export interface DocumentSessionSnapshot {
  version: 1
  document: string
  instances: Readonly<Record<string, Arguments>>
}

type Resolver = ReturnType<typeof mountDocumentState>
const mounted = new WeakMap<ParentNode, WeakMap<AbortSignal, Resolver>>()

export function documentState(
  root: ParentNode,
  signal: AbortSignal,
  shared?: IslandContext["contentValues"],
) {
  if (signal.aborted) return
  let entries = mounted.get(root)
  if (!entries) {
    entries = new WeakMap()
    mounted.set(root, entries)
  }
  let resolver = entries.get(signal)
  if (!resolver) {
    resolver = mountDocumentState(root, signal, shared)
    entries.set(signal, resolver)
  }
  return resolver
}

function mountDocumentState(
  root: ParentNode,
  signal: AbortSignal,
  shared: IslandContext["contentValues"],
) {
  const scopes = new Map<
    HTMLElement,
    { store: ContextScope; seed: Arguments; derived?: DocumentStateDerivations }
  >()
  function local(owner: HTMLElement) {
    const current = scopes.get(owner)
    if (current) return current
    const seed: unknown = JSON.parse(owner.dataset.docsState ?? "{}")
    const derived: unknown =
      owner.dataset.docsDerivedState && JSON.parse(owner.dataset.docsDerivedState)
    if (
      !record(seed) ||
      !isComputeArguments(seed) ||
      Array.isArray(seed) ||
      (derived !== undefined && !isDocumentStateDerivations(derived))
    )
      throw new Error("Invalid document State declaration.")
    const instance = { store: createDocumentStateStore(seed, derived), seed, derived }
    scopes.set(owner, instance)
    return instance
  }
  const inputs = new WeakMap<HTMLElement, DocumentInputs>()
  const contexts = new WeakMap<HTMLElement, ContextController>()
  function resolve(element: HTMLElement | null, reference: DocumentValueReference) {
    let owner = element?.closest<HTMLElement>("[data-docs-scope]") ?? null
    const selections: string[] = reference.select ? [reference.select] : []
    let { key, kind } = reference
    while (owner && kind === "props") {
      let bindings = inputs.get(owner)
      if (!bindings) {
        bindings = JSON.parse(owner.dataset.docsInputs ?? "{}") as DocumentInputs
        inputs.set(owner, bindings)
      }
      const input = Object.hasOwn(bindings, key) ? bindings[key] : undefined
      if (!input) return
      if (input.select) selections.unshift(input.select)
      key = input.key
      kind = input.kind
      owner = owner.parentElement?.closest<HTMLElement>("[data-docs-scope]") ?? null
    }
    const select = selections.join(".") || undefined
    if (signal.aborted) return
    if (kind === "context") {
      const surface = owner ?? element
      if (!surface || !shared) return
      let controller = contexts.get(surface)
      if (!controller) {
        controller = shared(surface, signal)
        if (!controller) return
        contexts.set(surface, controller)
      }
      return { controller, key, select }
    }
    if (!owner?.dataset.docsState) return
    const { store } = local(owner)
    return { controller: store, store, key, select }
  }
  for (const element of root.querySelectorAll<HTMLElement>("[data-docs-live-text]")) {
    const parts = JSON.parse(element.dataset.docsLiveText ?? "[]") as (
      string | DocumentValueReference
    )[]
    const text = parts.map((part) => (typeof part === "string" ? part : resolve(element, part)))
    let pending = false
    function update() {
      pending = false
      if (signal.aborted) return
      const value = text
        .map((part) => {
          if (typeof part === "string") return part
          if (part) return String(selectBindingValue(part.controller.get(part.key), part.select))
          return ""
        })
        .join("")
      const display = element.tagName === "CODE" ? value + "\n" : value
      if (element.textContent !== display) element.textContent = display
    }
    for (const part of text)
      if (part && typeof part !== "string")
        part.controller.subscribe(part.key, () => {
          if (pending) return
          pending = true
          queueMicrotask(update)
        })
    update()
  }
  for (const element of root.querySelectorAll<HTMLElement>("[data-docs-when]")) {
    const reference = JSON.parse(element.dataset.docsWhen ?? "null") as DocumentValueReference
    const test = resolve(element, reference)
    if (!test) continue
    const update = () => {
      const visible = selectBindingValue(test.controller.get(test.key), test.select) === true
      if (element.hidden === !visible) return
      element.hidden = !visible
      updateOutline(element)
    }
    test.controller.subscribe(test.key, update)
    update()
  }
  signal.addEventListener(
    "abort",
    () => {
      for (const { store } of scopes.values()) store.dispose()
      scopes.clear()
    },
    { once: true },
  )
  const binding = (element: HTMLElement, reference: DocumentValueReference, writable: boolean) => {
    const source = resolve(element, reference)
    if (!source) return
    return {
      key: source.key,
      select: source.select,
      controller: source.store
        ? source.store.bridge({
            read: [source.key],
            write: writable && reference.kind === "state" && !source.select ? [source.key] : [],
          })
        : source.controller,
    }
  }
  const doc = root instanceof Document ? root : root.ownerDocument
  const identity = JSON.stringify([
    doc?.location.pathname,
    doc?.querySelector<HTMLMetaElement>('meta[name="docs-build"]')?.content,
    root instanceof HTMLElement ? (root.dataset.docsAnchorPrefix ?? root.id) : undefined,
  ])
  function instances() {
    if (signal.aborted) throw new Error("Document session is disposed.")
    const entries = new Map<string, ReturnType<typeof local>>()
    for (const owner of root.querySelectorAll<HTMLElement>("[data-docs-state]")) {
      const key = owner.dataset.docsInstance ?? "document"
      if (entries.has(key)) throw new Error("Ambiguous document instance " + key)
      entries.set(key, local(owner))
    }
    return entries
  }
  return Object.assign(binding, {
    snapshot(): DocumentSessionSnapshot {
      return {
        version: 1,
        document: identity,
        instances: Object.fromEntries(
          [...instances()].map(([id, { store, seed }]) => [
            id,
            Object.fromEntries(Object.keys(seed).map((key) => [key, store.get(key)])),
          ]),
        ),
      }
    },
    restore(snapshot: DocumentSessionSnapshot) {
      const live = instances()
      if (
        !record(snapshot) ||
        snapshot.version !== 1 ||
        snapshot.document !== identity ||
        !record(snapshot.instances) ||
        Object.keys(snapshot.instances).length !== live.size
      )
        throw new Error("Snapshot belongs to a different document session.")
      // Validate every instance before changing any live store.
      for (const [id, { seed, derived }] of live) {
        const values = Object.hasOwn(snapshot.instances, id) && snapshot.instances[id]
        if (
          !record(values) ||
          !isComputeArguments(values) ||
          Array.isArray(values) ||
          Object.keys(values).length !== Object.keys(seed).length ||
          Object.keys(seed).some((key) => !Object.hasOwn(values, key))
        )
          throw new Error("Invalid State snapshot for " + id)
        const candidate = createDocumentStateStore(seed, derived)
        try {
          candidate.batch(() => {
            for (const [key, value] of Object.entries(values)) candidate.set(key, value)
          })
        } finally {
          candidate.dispose()
        }
      }
      for (const [id, { store }] of live)
        store.batch(() => {
          for (const [key, value] of Object.entries(snapshot.instances[id]!)) store.set(key, value)
        })
    },
  })
}

function updateOutline(element: HTMLElement) {
  const page = element.closest("[data-docs-page]") ?? element.ownerDocument
  const outlines = page.querySelectorAll<HTMLElement>("[data-docs-toc]")
  const headings = element.querySelectorAll<HTMLElement>("[data-docs-conditional-heading][id]")
  for (const outline of outlines) {
    for (const heading of headings) {
      const href = "#" + encodeURIComponent(heading.id)
      const existing = [...outline.querySelectorAll<HTMLAnchorElement>("a[href^='#']")].find(
        (link) => link.getAttribute("href") === href,
      )
      const hidden = !!heading.closest("[data-docs-when][hidden]")
      if (existing) {
        if (hidden && existing.hasAttribute("data-docs-conditional-link")) existing.remove()
        else {
          existing.hidden = hidden
          existing.style.display = hidden ? "none" : ""
        }
      } else if (!hidden) {
        const link = element.ownerDocument.createElement("a")
        link.href = href
        link.dataset.level = "1"
        link.dataset.docsConditionalLink = ""
        link.textContent = heading.textContent
        outline.append(link)
      }
    }
    if (outline.hasAttribute("data-docs-conditional-outline"))
      outline.hidden = !outline.querySelector("a[href^='#']:not([hidden])")
  }
}
