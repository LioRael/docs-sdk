import { createPlaygroundBehavior } from "@docs-sdk-dev/solid/content/playground"
import { createSignal, For, Show, onCleanup, onSettled, untrack } from "solid-js"
import { render, type JSX } from "@solidjs/web"
import { Collapsible, CollapsibleTrigger, CollapsiblePanel } from "@ui-sdk/solid/collapsible"
import { Button } from "@ui-sdk/solid/button"
import { resolveContext } from "@docs-sdk-dev/core/document-reader"
import { pageContext, watchPackageManager } from "./package-manager.ts"
import examples, { sources } from "virtual:docs-examples"
import { Field, FieldLabel } from "@ui-sdk/solid/field"
import { Input } from "@ui-sdk/solid/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/solid/select"
import { Switch, SwitchThumb } from "@ui-sdk/solid/switch"
import type { ExampleControls, IslandPreload } from "@docs-sdk-dev/core"
import { resourceIsland } from "@docs-sdk-dev/web/resource-preview"
import { mountedIslandResource, type IslandScheduling } from "./island-plan.ts"
import { variantContextKeys } from "@docs-sdk-dev/web/context-bridge"
import type { ContextScopeIdentity } from "@docs-sdk-dev/core/context"
import { fill, readClientLabels } from "@docs-sdk-dev/web/labels"

type RegisterPlayground = ReturnType<typeof import("./agent.ts").connect>
type Example = (props?: {
  docsContext?: import("@docs-sdk-dev/core/context").ContextController
}) => JSX.Element
type Loader = () => Promise<{ default: Example }>

type Value = string | number | boolean | undefined

/** Controls for the props a reader can change, from the facts the build extracted. */
function Controls(props: {
  inline?: boolean
  controls: ExampleControls
  values: Record<string, Value>
  set: (name: string, value: Value) => void
  reset: () => void
}) {
  const labels = readClientLabels()
  return (
    <fieldset class={props.inline ? "preview-controls" : "playground-controls"}>
      <legend>{labels.props}</legend>
      <For each={props.controls.props}>
        {(control) => {
          const value = () => props.values[control.name]
          if (control.kind === "boolean")
            return (
              <label class={props.inline ? "preview-control" : "control"} data-kind="boolean">
                <span>{control.name}</span>
                <Switch
                  checked={value() === true}
                  onCheckedChange={(checked) => props.set(control.name, checked)}
                >
                  <SwitchThumb />
                </Switch>
              </label>
            )
          if (control.kind === "select") {
            const select = (
              <Select
                value={typeof value() === "string" ? (value() as string) : null}
                onValueChange={(next) => props.set(control.name, next ?? undefined)}
                placeholder="—"
              >
                <SelectLabel>{control.name}</SelectLabel>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <For each={control.options ?? []}>
                    {(option) => <SelectItem value={option}>{option}</SelectItem>}
                  </For>
                </SelectContent>
              </Select>
            )
            return props.inline ? <div class="preview-control">{select}</div> : select
          }
          return (
            <Field class={props.inline ? "preview-control" : "control"} data-kind={control.kind}>
              <FieldLabel>{control.name}</FieldLabel>
              <Input
                type={control.kind === "number" ? "number" : "text"}
                value={value() === undefined ? "" : String(value())}
                onValueChange={(text) =>
                  props.set(
                    control.name,
                    control.kind === "number" ? (text === "" ? undefined : Number(text)) : text,
                  )
                }
              />
            </Field>
          )
        }}
      </For>
      <Button class="playground-reset" onClick={() => props.reset()}>
        {labels.resetProps}
      </Button>
    </fieldset>
  )
}

function Playground(props: {
  context?: import("@docs-sdk-dev/core/context").ContextController
  register?: RegisterPlayground
  name: string
  load?: Loader
  foreign?: string
  inline?: boolean
  controls?: ExampleControls
  component?: () => Promise<Record<string, unknown>>
}) {
  const labels = readClientLabels()
  const [example, setExample] = createSignal<Example>()
  const [error, setError] = createSignal(false)
  // With controls, the component itself renders with the reader's props, starting from the example's own.
  const behavior = createPlaygroundBehavior(() => props.controls)
  const { values, set, reset } = behavior
  let expanded = !!props.inline
  if (props.register && props.controls && (props.component || props.foreign))
    onCleanup(
      props.register({
        name: props.name,
        active: () => expanded && !!example(),
        controls: props.controls.props,
        behavior,
      }),
    )
  let pending: Promise<void> | undefined
  let disposed = false
  onCleanup(() => {
    disposed = true
  })
  function open(opened: boolean) {
    expanded = opened
    if (!opened || pending || example()) return
    setError(false)
    const loaded = props.foreign
      ? Promise.resolve({
          default: () => {
            const inputs = { ...props.controls?.fixed, ...values() }
            return untrack(() => (
              <FrameworkExample
                moduleKey={props.foreign!}
                context={props.context}
                inputs={inputs}
              />
            ))
          },
        })
      : props.controls && props.component
        ? props.component().then((module) => {
            const Component = module[props.controls!.export] as
              ((input: Record<string, unknown>) => JSX.Element) | undefined
            if (!Component) throw new Error("missing export")
            return {
              default: () => {
                // Reading the values here mounts the component again on each change, so props such as defaultOpen apply.
                const { children, ...rest } = { ...props.controls!.fixed, ...values() }
                return untrack(() => (
                  <Component {...rest} {...(props.context && { docsContext: props.context })}>
                    {children as JSX.Element}
                  </Component>
                ))
              },
            }
          })
        : props.load!()
    pending = loaded
      .then((module) => {
        if (!disposed) setExample(() => module.default)
      })
      .catch(() => {
        if (!disposed) setError(true)
      })
      .finally(() => {
        pending = undefined
      })
  }
  const preview = () => (
    <div
      class="example-body"
      data-agent-confirm={props.name}
      aria-live="polite"
      aria-busy={!example() && !error() ? "true" : "false"}
    >
      {(() => {
        const Component = example()
        if (Component) return Component(props.context ? { docsContext: props.context } : undefined)
        if (!error()) return labels.exampleLoading
        return props.inline ? (
          <Button onClick={() => location.reload()}>{labels.retryExample}</Button>
        ) : (
          labels.exampleFailed
        )
      })()}
    </div>
  )
  const controls = () =>
    props.controls &&
    example() && (
      <Controls
        inline={props.inline}
        controls={props.controls}
        values={values()}
        set={set}
        reset={reset}
      />
    )
  if (props.inline) {
    onSettled(() => open(true))
    return (
      <>
        {controls()}
        {preview()}
      </>
    )
  }
  return (
    <Collapsible
      aria-label={fill(labels.runExampleNamed, { name: props.name })}
      onOpenChange={open}
    >
      <CollapsibleTrigger aria-label={fill(labels.runExampleNamed, { name: props.name })}>
        {labels.runExample}
      </CollapsibleTrigger>
      <CollapsiblePanel>
        {preview()}
        {controls()}
      </CollapsiblePanel>
    </Collapsible>
  )
}

/** Keep a context-bound framework island inside the same availability boundary as Solid playgrounds. */
function FrameworkExample(props: {
  moduleKey: string
  context?: import("@docs-sdk-dev/core/context").ContextController
  inputs?: Record<string, unknown>
}) {
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  let surface!: HTMLDivElement
  onSettled(() => {
    void import("./components.tsx")
      .then((module) => {
        if (!controller.signal.aborted)
          module.mount(controller.signal, surface, () => props.context)
      })
      .catch((error) => {
        if (!controller.signal.aborted) console.error("Could not load the example adapter.", error)
      })
  })
  return (
    <div ref={surface}>
      <div
        data-docs-island=""
        data-docs-component={props.moduleKey}
        data-docs-props={JSON.stringify(props.inputs ?? {})}
      />
    </div>
  )
}

type ContextBridge = import("./context-bridge.ts").IslandContext
type WebVariant = import("@docs-sdk-dev/core").ExampleVariant & { island?: string }

function assetUrl(path: string) {
  return (document.documentElement.dataset.docsRoot ?? "/").replace(/\/$/, "") + "/" + path
}

async function mountResource(
  host: HTMLElement,
  variant: WebVariant,
  signal: AbortSignal,
  bridge?: ContextBridge,
  scheduling?: IslandScheduling,
) {
  const resource = variant.resource!
  const surface = document.createElement("div")
  surface.dataset.docsIsland = ""
  surface.dataset.docsComponent = variant.id
  if (variant.preload) surface.dataset.docsPreload = variant.preload
  host.append(surface)
  const { mountContentIslands } = await import("@docs-sdk-dev/solid/islands")
  if (signal.aborted) return
  mountContentIslands(
    host,
    { [variant.id]: resourceIsland(resource, assetUrl) },
    {
      signal,
      preloader: scheduling?.preloader,
      context: bridge && ((name, _, lifetime) => bridge(name, undefined, lifetime)),
      agentConfirmation: (name) => name,
      onError: (error) => console.error("Could not mount the resource preview.", error),
    },
  )
}
function observeExampleContext(
  ids: readonly string[],
  bridge: ContextBridge | undefined,
  signal: AbortSignal,
  publish: (context: Record<string, string>) => void,
  placement?: {
    identity?: ContextScopeIdentity
    placement?: import("@docs-sdk-dev/core").ContentScope
  },
) {
  let values: Record<string, string> = {}
  const refresh = () => publish({ ...pageContext(), ...placement?.placement?.values, ...values })
  if (bridge?.observeSelectors) {
    const stop = bridge.observeSelectors(
      ids,
      (next) => {
        values = next
        refresh()
      },
      placement,
    )
    signal.addEventListener("abort", stop, { once: true })
  } else refresh()
  watchPackageManager(refresh, signal)
}

function mountVariants(
  element: HTMLElement,
  variants: WebVariant[],
  signal: AbortSignal,
  register?: RegisterPlayground,
  bridge?: ContextBridge,
  scheduling?: IslandScheduling,
) {
  const placement: import("@docs-sdk-dev/core").ContentScope | undefined =
    element.dataset.docsExampleScope && JSON.parse(element.dataset.docsExampleScope)
  const identity = {
    section: element.closest<HTMLElement>("[data-docs-context-section]")?.dataset
      .docsContextSection,
    example: element.dataset.docsExampleName,
  }
  const fallback = element.previousElementSibling?.matches("[data-docs-example-fallback]")
    ? (element.previousElementSibling as HTMLElement)
    : undefined
  const initialFallback = fallback?.innerHTML
  // When returning to the server-selected variant keep the published anchors and renderer markup.
  const initial =
    element.dataset.docsExampleContext &&
    resolveContext(variants, JSON.parse(element.dataset.docsExampleContext))
  const original = initial && initial.status === "exact" ? initial.value : undefined
  let current: WebVariant | undefined
  let lifetime: AbortController | undefined
  function select(context: Record<string, string>) {
    const result = resolveContext(variants, context)
    const next = result.status === "exact" ? result.value : undefined
    if (lifetime && next === current) return
    lifetime?.abort()
    const controller = new AbortController()
    lifetime = controller
    current = next
    const localBridge: ContextBridge | undefined =
      bridge &&
      ((name, _, signal) => bridge(name, placement, signal ?? controller.signal, identity))
    element.replaceChildren()
    if (fallback) {
      const html =
        initial && next === original
          ? initialFallback
          : (next?.fallbackHtml ?? element.dataset.docsExampleGroupFallback)
      fallback.hidden = !next && html === undefined
      if (html !== undefined && html !== fallback.innerHTML) fallback.innerHTML = html
    }
    if (!next) {
      const message = document.createElement("p")
      message.setAttribute("role", "status")
      message.textContent =
        result.status === "ambiguous"
          ? "Ambiguous example for this context."
          : "Example unavailable for this context."
      element.append(message)
      return
    }
    const host = document.createElement("div")
    host.dataset.docsExample = next.source
    host.dataset.docsExampleName = next.id
    host.dataset.docsExampleVariantContext = JSON.stringify(next.context)
    controller.signal.addEventListener(
      "abort",
      () => {
        delete host.dataset.docsExampleVariantContext
      },
      { once: true },
    )
    if (next.export) host.dataset.docsExampleExport = next.export
    if (next.preload) host.dataset.docsPreload = next.preload
    if (next.island) host.dataset.docsExampleIsland = next.island
    if (next.controls) host.dataset.docsControls = JSON.stringify(next.controls)
    element.append(host)
    for (const path of next.files ?? [next.source]) {
      const source = document.createElement("details")
      source.className = "prose"
      const title = document.createElement("summary")
      title.textContent = path
      const code = document.createElement("code")
      const pre = document.createElement("pre")
      pre.dataset.docsExampleSource = ""
      pre.append(code)
      source.append(title, pre)
      source.addEventListener(
        "toggle",
        async () => {
          if (!source.open || code.hasChildNodes()) return
          try {
            let text: string
            if (next.resource) {
              const response = await fetch(assetUrl(next.resource.source), {
                signal: controller.signal,
              })
              if (!response.ok) throw new Error("Source unavailable")
              text = await response.text()
            } else text = (await sources[path]!()).default
            const copy = await import("./copy.tsx")
            if (!controller.signal.aborted && !code.hasChildNodes()) {
              code.textContent = text
              copy.mount(controller.signal, source)
            }
          } catch {
            if (!controller.signal.aborted) code.textContent = "Source unavailable."
          }
        },
        { signal: controller.signal },
      )
      element.append(source)
    }
    if (next.resource) void mountResource(host, next, controller.signal, localBridge, scheduling)
    else mount(controller.signal, register, localBridge, element, scheduling)
  }
  signal.addEventListener(
    "abort",
    () => {
      lifetime?.abort()
      if (fallback) {
        fallback.hidden = false
        fallback.innerHTML = initialFallback ?? ""
      }
    },
    { once: true },
  )
  observeExampleContext(variantContextKeys(variants), bridge, signal, select, {
    identity,
    placement,
  })
}
export function mount(
  signal: AbortSignal,
  register?: RegisterPlayground,
  bridge?: ContextBridge,
  root: ParentNode = document,
  scheduling?: IslandScheduling,
) {
  const inline = document.documentElement.dataset.docsPreset === "fumadocs"
  for (const element of root.querySelectorAll<HTMLElement>("[data-docs-example]")) {
    if (element.dataset.docsExampleVariants) {
      mountVariants(
        element,
        JSON.parse(element.dataset.docsExampleVariants),
        signal,
        register,
        bridge,
        scheduling,
      )
      continue
    }
    const file = element.dataset.docsExample
    const name = element.dataset.docsExampleName
    if (!file || !name) continue
    const loader = Object.hasOwn(examples, file) ? examples[file] : undefined
    const exported = element.dataset.docsExampleExport
    const load =
      loader && exported && exported !== "default"
        ? async () => {
            const module = (await loader()) as Record<string, Example>
            if (!Object.hasOwn(module, exported) || typeof module[exported] !== "function")
              throw new Error("Missing example export: " + exported)
            return { default: module[exported]! }
          }
        : loader
    const controls = element.dataset.docsControls
      ? (JSON.parse(element.dataset.docsControls) as ExampleControls)
      : undefined
    const component =
      controls && Object.hasOwn(examples, controls.source)
        ? (examples[controls.source] as unknown as () => Promise<Record<string, unknown>>)
        : undefined
    const foreign = element.dataset.docsExampleIsland
    if (load || foreign) {
      element.replaceChildren()
      element.hidden = false
      const identity = {
        section: element.closest<HTMLElement>("[data-docs-context-section]")?.dataset
          .docsContextSection,
        example: element.dataset.docsExampleName,
      }
      const placement = element.dataset.docsExampleScope
        ? (JSON.parse(
            element.dataset.docsExampleScope,
          ) as import("@docs-sdk-dev/core").ContentScope)
        : undefined
      const context = bridge?.(name, placement, signal, identity)
      const required: Record<string, string> | undefined = element.dataset.docsExampleContext
        ? JSON.parse(element.dataset.docsExampleContext)
        : undefined
      const [available, setAvailable] = createSignal(!required)
      if (required)
        observeExampleContext(
          Object.keys(required),
          bridge,
          signal,
          (effective) =>
            setAvailable(resolveContext([{ context: required }], effective).status === "exact"),
          { identity, placement },
        )
      const requirements = Object.entries(required ?? {})
        .map(([key, value]) => key + "=" + value)
        .join(", ")
      function availableExample() {
        if (scheduling) {
          const inventory = foreign
            ? scheduling.resources.components
            : scheduling.resources.examples
          const key = foreign ?? (component ? (controls?.source ?? file!) : file!)
          const resource = Object.hasOwn(inventory, key) ? inventory[key] : undefined
          if (resource) {
            const lifetime = new AbortController()
            onCleanup(() => lifetime.abort())
            scheduling.preloader.watch(
              element,
              mountedIslandResource(document.documentElement.dataset.docsRoot ?? "/", resource),
              element.dataset.docsPreload as IslandPreload | undefined,
              inline || (foreign && !controls) ? "visible" : "interaction",
              lifetime.signal,
            )
          }
        }
        return foreign && !controls ? (
          <FrameworkExample moduleKey={foreign} context={context} />
        ) : (
          <Playground
            context={context}
            register={register}
            name={name!}
            foreign={foreign}
            load={load}
            inline={inline}
            controls={foreign || component ? controls : undefined}
            component={component}
          />
        )
      }
      const dispose = render(
        () => (
          <Show
            when={available()}
            fallback={<p>{fill(readClientLabels().exampleRequires, { context: requirements })}</p>}
          >
            {availableExample()}
          </Show>
        ),
        element,
      )
      signal.addEventListener("abort", dispose, { once: true })
    }
  }
}
