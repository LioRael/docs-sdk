import type { ExampleControls } from "@docs-sdk-dev/core"

export type PlaygroundValue = string | number | boolean | undefined
export interface PreviewSlotProps<Node> {
  name: string
  children: Node
  /** Workspace only. Render each part once instead of rendering children. */
  parts?: Record<"toolbar" | "preview" | "code" | "controls", () => Node>
  controls?: ExampleControls
  values(): Readonly<Record<string, PlaygroundValue>>
  set(name: string, value: PlaygroundValue): void
  reset(): void
  files: readonly string[]
  file(): string | undefined
  selectFile(file: string): void
  code(): string | undefined
  narrow(): boolean
  setNarrow(value: boolean): void
  mode(): "light" | "dark" | undefined
  setMode(value: "light" | "dark" | undefined): void
  fullscreen(): boolean
  toggleFullscreen(): void
  panel(): string | undefined
  selectPanel(panel?: "props" | "trace"): void
  view(): string
  selectView(view: "code" | "preview"): void
}
export type PreviewSlots<Node> = Partial<
  Record<
    "workspace" | "toolbar" | "preview" | "code" | "controls",
    (props: PreviewSlotProps<Node>) => Node
  >
>

type Value = PlaygroundValue
function accepts(control: ExampleControls["props"][number], value: Value) {
  if (value === undefined) return true
  switch (control.kind) {
    case "select":
      return typeof value === "string" && control.options?.includes(value)
    case "number":
      return typeof value === "number" && Number.isFinite(value)
    case "boolean":
      return typeof value === "boolean"
    default:
      return typeof value === "string"
  }
}

export function createPlaygroundStore(controls: () => ExampleControls | undefined) {
  const initial = () =>
    Object.fromEntries(
      (controls()?.props ?? []).map((control) => [control.name, control.value]),
    ) as Record<string, Value>
  const server = initial()
  let current = server
  const listeners = new Set<() => void>()
  function publish(values: Record<string, Value>) {
    current = values
    for (const listener of listeners) listener()
  }
  return {
    values: () => current,
    serverSnapshot: () => server,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    set(name: string, value: Value) {
      const control = controls()?.props.find((control) => control.name === name)
      if (!control || !accepts(control, value)) return false
      if (!Object.is(current[name], value)) publish({ ...current, [name]: value })
      return true
    },
    reset() {
      publish(initial())
    },
  }
}

/** Produce an additional, copyable usage file. Never edit the captured source. */
export function playgroundUsage(
  controls: ExampleControls,
  values: Readonly<Record<string, PlaygroundValue>>,
  importFrom: string,
) {
  const name = controls.export
  if (!importFrom.trim() || !/^[A-Z][\w$]*$|^default$/.test(name)) return
  const tag = name === "default" ? "Example" : name
  const props: string[] = []
  for (const [key, value] of Object.entries({ ...controls.fixed, ...values })) {
    if (!/^[a-zA-Z_$][\w$-]*$/.test(key) || ["ref", "key", "__proto__"].includes(key)) return
    if (value === undefined) continue
    if (
      typeof value === "number"
        ? !Number.isFinite(value)
        : !["boolean", "string"].includes(typeof value)
    )
      return
    props.push(key + "={" + (Object.is(value, -0) ? "-0" : JSON.stringify(value)) + "}")
  }
  const binding = name === "default" ? tag : "{ " + tag + " }"
  const wrapper = tag === "Demo" ? "PreviewDemo" : "Demo"
  return (
    "import " +
    binding +
    " from " +
    JSON.stringify(importFrom) +
    "\n\nexport default function " +
    wrapper +
    "() {\n  return <" +
    [tag, ...props].join(" ") +
    " />\n}\n"
  )
}

/** Create once per page. Incompatible schemas never share a store. */
export function createPlaygroundGroup() {
  const stores = new Map<string, ReturnType<typeof createPlaygroundStore>>()
  return (group: string, controls: ExampleControls) => {
    const key = JSON.stringify([
      group,
      controls.props.map(({ name, kind, options, value }) => [name, kind, options, value]),
    ])
    let store = stores.get(key)
    if (!store) {
      store = createPlaygroundStore(() => controls)
      stores.set(key, store)
    }
    return store
  }
}

/** Bind one trusted island to editable props. The host owns its fallback, controls and layout. */
export function mountPlayground(
  host: HTMLElement,
  options: {
    load: import("./island-adapter.js").IslandLoader
    controls?: ExampleControls
    store?: ReturnType<typeof createPlaygroundStore>
    context?: import("@docs-sdk-dev/core/context").ContextController
    onError?(error: unknown): void
    onReady?(): void
    theme?: import("@docs-sdk-dev/core").ExamplePreview["theme"]
  },
) {
  const store = options.store ?? createPlaygroundStore(() => options.controls)
  const fallback = Array.from(host.childNodes)
  let disposed = false
  let lifetime: AbortController | undefined
  let instance: import("./island-adapter.js").IslandInstance | undefined
  function inputs() {
    const props: Record<string, import("@docs-sdk-dev/core").ComponentValue> = {
      ...options.controls?.fixed,
    }
    for (const [name, value] of Object.entries(store.values())) {
      if (value === undefined) delete props[name]
      else props[name] = value
    }
    return props
  }
  function release() {
    lifetime?.abort()
    lifetime = undefined
    instance?.dispose()
    instance = undefined
    host.replaceChildren(...fallback)
  }
  async function mount() {
    if (disposed) return
    if (lifetime) release()
    lifetime = new AbortController()
    const { signal } = lifetime
    const target = host.ownerDocument.createElement("div")
    if (options.theme !== "inherit") target.dataset.docsStyleIsolate = ""
    try {
      const activate = await options.load()
      if (signal.aborted) return
      if (options.load.connectedHost) {
        target.hidden = true
        host.append(target)
      }
      const snapshot = store.values()
      const root = host.getRootNode()
      const active = await activate({
        host: target,
        props: inputs(),
        signal,
        context: options.context,
        portalRoot: root instanceof ShadowRoot ? root : target,
        inline: false,
        children: [],
      })
      const mounted = typeof active === "function" ? { dispose: active } : active
      if (signal.aborted) {
        mounted.dispose()
        return
      }
      instance = mounted
      if (snapshot !== store.values()) {
        if (!mounted.update) {
          void mount()
          return
        }
        mounted.update(inputs())
      }
      target.hidden = false
      host.replaceChildren(target)
      options.onReady?.()
    } catch (error) {
      if (!signal.aborted) {
        release()
        options.onError?.(error)
      }
    }
  }
  const stop = store.subscribe(() => {
    if (!instance) return
    if (!instance.update) {
      void mount()
      return
    }
    try {
      instance.update(inputs())
    } catch (error) {
      release()
      options.onError?.(error)
    }
  })
  void mount()
  return {
    ...store,
    retry: mount,
    dispose() {
      disposed = true
      stop()
      if (lifetime) release()
    },
  }
}
