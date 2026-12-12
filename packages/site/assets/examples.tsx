import { createPlaygroundGroup, playgroundUsage } from "@docs-sdk-dev/web/playground"
import { createPlaygroundBehavior, type PreviewSlots } from "@docs-sdk-dev/solid/content/playground"
import {
  createEffect,
  createMemo,
  Errored,
  createSignal,
  createUniqueId,
  For,
  Show,
  onCleanup,
  onSettled,
  untrack,
} from "solid-js"
import { Portal, render, type JSX } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from "@ui-sdk/solid/tabs"
import { CopyCodeIcon } from "@docs-sdk-dev/solid/internal/copy-icon"
import { observe } from "@ui-sdk/core/observe"
import { Toggle, ToggleGroup } from "@ui-sdk/solid/toggle"
import { resolveContext } from "@docs-sdk-dev/reader"
import {
  pageContext,
  scoped,
  supportedChoice,
  selectChoice,
  watchPackageManager,
} from "./package-manager.ts"
import examples, { sources } from "virtual:docs-examples"
import { Field, FieldLabel } from "@ui-sdk/solid/field"
import { Input } from "@ui-sdk/solid/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemText,
  SelectLabel,
  SelectList,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/solid/select"
import { Switch, SwitchThumb } from "@ui-sdk/solid/switch"
import type {
  ExamplePreview,
  ExampleControls,
  ExampleSetup,
  IslandPreload,
} from "@docs-sdk-dev/core"
import { observeExampleContext } from "./example-context.ts"
import { resourceIsland } from "@docs-sdk-dev/web/resource-preview"
import { mountedIslandResource, type IslandScheduling } from "./island-plan.ts"
import { variantContextKeys } from "@docs-sdk-dev/web/context-bridge"
import { ExampleInstallation } from "./example-installation.tsx"
import { exampleSizeMotion } from "./example-size.ts"
import { prepareSourceHighlight } from "./example-source-highlight.ts"
import { encode, numberCodeLines } from "./code-lines.ts"
import { ExampleResetIcon } from "./example-reset-icon.tsx"
import { ExampleToolIcon } from "./example-tool-icon.tsx"
import { fill, readClientLabels } from "@docs-sdk-dev/web/client-labels"
import "./example-trace.css"

type RegisterPlayground = ReturnType<typeof import("./agent.ts").connect>
type Example = (props?: {
  docsContext?: import("@docs-sdk-dev/core/context").ContextController
}) => JSX.Element
type Loader = () => Promise<{ default: Example }>

type Value = string | number | boolean | undefined

type ExampleSource = { file: string; load(signal: AbortSignal): Promise<string> }

function moduleSources(files: readonly string[]): readonly ExampleSource[] {
  return files
    .filter((file) => Object.hasOwn(sources, file))
    .map((file) => ({
      file,
      load: async () => (await sources[file]!()).default,
    }))
}

type TraceEntry = { label: string; detail: string; values?: [string, string] }

function traceValue(value: unknown): string {
  if (value === undefined) return "—"
  if (typeof value === "string") return value.length > 96 ? value.slice(0, 96) + "…" : value
  if (value === null || typeof value === "number" || typeof value === "boolean")
    return String(value)
  return "…"
}

type ExampleEditor = {
  trace?(): TraceEntry[]
  controls: ExampleControls
  values(): Record<string, Value>
  set(name: string, value: Value): void
  reset(): void
}

function mountInstallation(
  host: HTMLElement,
  setup: ExampleSetup,
  labels: ReturnType<typeof readClientLabels>,
) {
  const frame = host.closest("[data-docs-example-frame]")
  if (!frame) return
  const fallback = frame.nextElementSibling
  const published =
    fallback instanceof HTMLElement && fallback.hasAttribute("data-docs-example-installation")
      ? fallback
      : undefined
  const section = published ?? document.createElement("section")
  const anchor = published
    ? published.querySelector("h2")?.id || undefined
    : document.getElementById("installation")
      ? undefined
      : "installation"
  section.setAttribute("data-docs-example-installation", "")
  if (!published) frame.after(section)
  section.replaceChildren()
  const [manager, setManager] = createSignal(pageContext().packageManager)
  const lifetime = new AbortController()
  function sync() {
    setManager(pageContext().packageManager)
  }
  const dispose = render(
    () => (
      <ExampleInstallation
        setup={setup}
        manager={manager()}
        title={labels.exampleSetup}
        anchor={anchor}
        linkHeading={
          document.documentElement.hasAttribute("data-docs-islands-theme") &&
          document.documentElement.dataset.docsHeadingAnchors !== "off"
        }
        labels={labels}
        available={(value) => supportedChoice("packageManager", value)}
        select={(value) => {
          selectChoice("packageManager", value)
          sync()
        }}
      />
    ),
    section,
  )
  watchPackageManager(sync, lifetime.signal)
  onCleanup(() => {
    lifetime.abort()
    dispose()
    section.remove()
  })
}

type PreviewOptions = {
  preview?: ExamplePreview
  slots?: PreviewSlots
}
function Isolated(props: { files: readonly ExampleSource[]; children: JSX.Element }) {
  const host = document.createElement("div")
  const shadow = host.attachShadow({ mode: "open" })
  const styles = untrack(() => props.files.filter((file) => /\.css$/i.test(file.file)))
  const labels = readClientLabels()
  const [status, setStatus] = createSignal(styles.length ? labels.exampleLoading : "")
  if (styles.length) {
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    void Promise.all(styles.map((file) => file.load(controller.signal)))
      .then((sources) => {
        if (controller.signal.aborted) return
        for (const css of sources) {
          const style = document.createElement("style")
          style.textContent = css
          shadow.append(style)
        }
        setStatus("")
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus(labels.exampleSourceFailed)
      })
  }
  return (
    <>
      {host}
      <Show when={!status()} fallback={<p role="status">{status()}</p>}>
        <Portal mount={shadow}>{props.children}</Portal>
      </Show>
    </>
  )
}

function ExampleWorkspace(
  props: PreviewOptions & {
    host: HTMLElement
    editor?: ExampleEditor
    files: readonly ExampleSource[]
    setup?: ExampleSetup
    children: JSX.Element
  },
) {
  const labels = readClientLabels()
  untrack(() => {
    if (props.setup) mountInstallation(props.host, props.setup, labels)
  })
  const sizeMotion = untrack(() => exampleSizeMotion(props.host))
  onCleanup(sizeMotion.dispose)
  const options = untrack(() => props.preview)
  const layout = options?.layout ?? "tabs"
  const tools = options?.tools && layout !== "code"
  const [width, setWidth] = createSignal(false)
  const [mode, setMode] = createSignal<"light" | "dark">()
  const [fullscreen, setFullscreen] = createSignal(false)
  let surface!: HTMLDivElement
  if (tools && document.fullscreenEnabled) {
    const sync = () => setFullscreen(document.fullscreenElement === surface)
    document.addEventListener("fullscreenchange", sync)
    onCleanup(() => document.removeEventListener("fullscreenchange", sync))
  }
  const files = createMemo(() => {
    if (layout === "preview") return []
    const editor = props.editor
    const usage =
      editor &&
      options?.importFrom &&
      playgroundUsage(editor.controls, editor.values(), options.importFrom)
    if (!usage) return props.files
    const file = props.files.some(({ file }) => file === "Usage.tsx")
      ? "preview/Usage.tsx"
      : "Usage.tsx"
    return [{ file, load: async () => usage }, ...props.files]
  })
  const hasCode = () => files().length > 0
  const tabs = () => layout === "tabs" && hasCode()
  const [view, updateView] = createSignal(
    untrack(() =>
      layout === "code" || (tabs() && props.host.hasAttribute("data-docs-example-code-open"))
        ? "code"
        : "preview",
    ),
  )
  function setView(view: string) {
    props.host.toggleAttribute("data-docs-example-code-open", view === "code")
    updateView(view)
  }
  const [panel, setPanel] = createSignal<string[]>([])
  const activePanel = () => panel()[0]
  const propsId = createUniqueId()
  const traceId = createUniqueId()
  const [file, setFile] = createSignal<string>()
  const selectedFile = () => files().find((source) => source.file === file()) ?? files()[0]
  const source = () => (!tabs() || view() === "code" ? selectedFile() : undefined)
  const [result, setResult] = createSignal<{
    source: ExampleSource
    code?: string
    formatted?: ReturnType<typeof numberCodeLines>
    highlighted?: boolean
  }>()
  const preparedSources = new WeakMap<ExampleSource, NonNullable<ReturnType<typeof result>>>()
  createEffect(
    () => source(),
    (selected) => {
      if (!selected || preparedSources.has(selected)) return
      const lifetime = new AbortController()
      void selected
        .load(lifetime.signal)
        .then(async (code) => {
          if (lifetime.signal.aborted) return
          const { docsSyntaxLight, docsSyntaxDark } = document.documentElement.dataset
          const highlighted = await prepareSourceHighlight(
            code,
            selected.file,
            {
              light: docsSyntaxLight,
              dark: docsSyntaxDark,
            },
            lifetime.signal,
          )
          if (lifetime.signal.aborted) return
          const prepared = {
            source: selected,
            code,
            formatted: highlighted ?? numberCodeLines(encode(code.replaceAll("\r\n", "\n"))),
            highlighted: !!highlighted,
          }
          preparedSources.set(selected, prepared)
          setResult(prepared)
        })
        .catch(() => {
          if (!lifetime.signal.aborted) setResult({ source: selected })
        })
      return () => lifetime.abort()
    },
  )
  const code = () => {
    const selected = source()
    const current = result()
    return current?.source === selected ? current : selected && preparedSources.get(selected)
  }
  const title = (path: string) => {
    const name = path.split("/").at(-1)!
    return files().filter(({ file }) => file.split("/").at(-1) === name).length > 1 ? path : name
  }
  function Slot(slot: { region: keyof PreviewSlots; children: JSX.Element }) {
    const Custom = untrack(() => props.slots?.[slot.region])
    return Custom ? (
      <Custom
        name={props.host.dataset.docsExampleName ?? ""}
        controls={props.editor?.controls}
        values={() => props.editor?.values() ?? {}}
        set={(key, value) => props.editor?.set(key, value)}
        reset={() => props.editor?.reset()}
        files={files().map((item) => item.file)}
        file={() => selectedFile()?.file}
        selectFile={setFile}
        code={() => code()?.code}
        view={view}
        selectView={(next) => {
          if (tabs()) setView(next)
        }}
      >
        {slot.children}
      </Custom>
    ) : (
      <>{slot.children}</>
    )
  }
  const toolbar = () => (
    <Slot region="toolbar">
      <Show when={hasCode() || props.editor || tools}>
        <div class="playground-toolbar">
          <Show when={tabs()}>
            <TabsList aria-label={labels.exampleViews} class="playground-views">
              <TabsTab value="preview" class="docs-frame-tab">
                {labels.examplePreview}
              </TabsTab>
              <TabsTab value="code" class="docs-frame-tab">
                {labels.exampleCode}
              </TabsTab>
              <TabsIndicator />
            </TabsList>
          </Show>
          <Show when={tools && view() === "preview"}>
            <Button
              class="playground-tool"
              aria-label={labels.exampleViewport}
              title={labels.exampleViewport}
              aria-pressed={width() ? "true" : "false"}
              onClick={() => setWidth(!width())}
            >
              <ExampleToolIcon name="viewport" />
            </Button>
            <Button
              class="playground-tool"
              aria-label={labels.appearance}
              title={labels.appearance}
              aria-pressed={mode() === "dark" ? "true" : "false"}
              onClick={() => {
                const dark = mode()
                  ? mode() === "dark"
                  : getComputedStyle(surface).colorScheme === "dark"
                setMode(dark ? "light" : "dark")
              }}
            >
              <ExampleToolIcon name="appearance" />
            </Button>
            <Show when={document.fullscreenEnabled}>
              <Button
                class="playground-tool"
                aria-label={labels.exampleFullscreen}
                title={labels.exampleFullscreen}
                aria-pressed={fullscreen() ? "true" : "false"}
                onClick={() => {
                  const request = fullscreen()
                    ? document.exitFullscreen()
                    : surface.requestFullscreen()
                  void request.catch(() => setFullscreen(false))
                }}
              >
                <ExampleToolIcon name="fullscreen" />
              </Button>
            </Show>
          </Show>
          <Show when={view() === "preview" && props.editor}>
            {(editor) => (
              <div class="playground-editor-actions">
                <ToggleGroup
                  class="playground-panel-toggles"
                  aria-label={labels.exampleTraceTools}
                  value={panel()}
                  onValueChange={(value) => {
                    sizeMotion.beforeChange()
                    setPanel(value)
                  }}
                >
                  <Toggle
                    value="props"
                    class="playground-tool"
                    aria-expanded={activePanel() === "props" ? "true" : "false"}
                    aria-controls={propsId}
                  >
                    <ExampleToolIcon name="props" />
                    {labels.props}
                  </Toggle>
                  <Show when={editor().trace}>
                    <Toggle
                      value="trace"
                      class="playground-tool"
                      aria-expanded={activePanel() === "trace" ? "true" : "false"}
                      aria-controls={traceId}
                    >
                      <ExampleToolIcon name="trace" />
                      {labels.exampleTrace}
                    </Toggle>
                  </Show>
                </ToggleGroup>
                <Button
                  class="playground-tool"
                  aria-label={labels.resetProps}
                  title={labels.resetProps}
                  onClick={() => editor().reset()}
                >
                  <ExampleResetIcon />
                </Button>
              </div>
            )}
          </Show>
          <Show when={source()}>
            {(selected) => (
              <div class="playground-source-actions">
                <Show
                  when={files().length > 1}
                  fallback={
                    <span class="playground-filename" title={title(selected().file)}>
                      <ExampleToolIcon name="file" />
                      <span>{title(selected().file)}</span>
                    </span>
                  }
                >
                  <Select
                    items={files().map(({ file }) => ({ value: file, label: title(file) }))}
                    value={selected().file}
                    onValueChange={(value) => {
                      if (value !== null) setFile(value)
                    }}
                  >
                    <SelectTrigger
                      aria-label={labels.exampleSource}
                      class="playground-file-trigger"
                    >
                      <ExampleToolIcon name="file" />
                      <SelectValue>{title(selected().file)}</SelectValue>
                    </SelectTrigger>
                    <SelectContent
                      class="playground-file-menu"
                      data-docs-select-options=""
                      align="end"
                      sideOffset={6}
                    >
                      <SelectList />
                    </SelectContent>
                  </Select>
                </Show>
                <CopyCodeIcon
                  class="playground-tool playground-copy"
                  text={code()?.code ?? ""}
                  label={labels.copyCode}
                  disabled={code()?.code === undefined}
                  copied={labels.copied}
                  failed={labels.copyFailed}
                  feedbackMs={1500}
                />
              </div>
            )}
          </Show>
        </div>
      </Show>
    </Slot>
  )
  const sourcePanel = () => (
    <Slot region="code">
      <Show when={source()}>
        <div class="playground-code">
          <Show
            when={code()?.code !== undefined}
            fallback={
              <p class="playground-code-status" role="status">
                {code() ? labels.exampleSourceFailed : labels.exampleLoading}
              </p>
            }
          >
            <pre
              tabindex="0"
              data-docs-example-source=""
              data-highlighted={code()?.highlighted ? "" : undefined}
              style={{ "--docs-line-digits": `${code()?.formatted?.digits ?? 2}ch` }}
            >
              <Show when={code()?.formatted} fallback={<code>{code()?.code}</code>}>
                {(html) => <code innerHTML={html().code} />}
              </Show>
            </pre>
          </Show>
        </div>
      </Show>
    </Slot>
  )
  const preview = () => (
    <>
      <Slot region="preview">
        <Errored
          fallback={(_, retry) => (
            <Button data-docs-example-settled="" onClick={() => retry()}>
              {labels.retryExample}
            </Button>
          )}
        >
          {options?.isolated ? (
            <div class="example-body" data-docs-example-settled="">
              <Isolated files={props.files}>{props.children}</Isolated>
            </div>
          ) : (
            props.children
          )}
        </Errored>
      </Slot>
      <Slot region="controls">
        <Show when={props.editor}>
          {(editor) => (
            <>
              <section
                id={propsId}
                class="playground-panel"
                aria-label={labels.props}
                hidden={activePanel() !== "props"}
              >
                <Show when={activePanel() === "props"}>
                  <fieldset class="playground-controls">
                    <legend class="visually-hidden">{labels.props}</legend>
                    <For each={editor().controls.props}>
                      {(control) => {
                        const value = () => editor().values()[control.name]
                        if (control.kind === "boolean")
                          return (
                            <label class="playground-row">
                              <span class="playground-prop-name">{control.name}</span>
                              <span class="playground-prop-value">
                                <Switch
                                  checked={value() === true}
                                  onCheckedChange={(checked) => editor().set(control.name, checked)}
                                >
                                  <SwitchThumb />
                                </Switch>
                              </span>
                            </label>
                          )
                        if (control.kind === "select") {
                          const options = [...(control.options ?? [])]
                          return (
                            <div class="playground-row">
                              <Select
                                value={typeof value() === "string" ? (value() as string) : null}
                                onValueChange={(next) =>
                                  editor().set(control.name, next ?? undefined)
                                }
                                items={options}
                                placeholder="—"
                              >
                                <SelectLabel class="playground-prop-name">
                                  {control.name}
                                </SelectLabel>
                                <span class="playground-prop-value">
                                  <SelectTrigger class="playground-select-trigger">
                                    <SelectValue />
                                  </SelectTrigger>
                                </span>
                                <SelectContent
                                  class="playground-select-panel"
                                  data-docs-select-options=""
                                  alignItemWithTrigger
                                >
                                  <For each={options}>
                                    {(option) => (
                                      <SelectItem value={option}>
                                        <SelectItemText>{option}</SelectItemText>
                                      </SelectItem>
                                    )}
                                  </For>
                                </SelectContent>
                              </Select>
                            </div>
                          )
                        }
                        return (
                          <Field class="playground-row">
                            <FieldLabel class="playground-prop-name">{control.name}</FieldLabel>
                            <span class="playground-prop-value">
                              <Input
                                type={control.kind === "number" ? "number" : "text"}
                                value={value() === undefined ? "" : String(value())}
                                onValueChange={(text) =>
                                  editor().set(
                                    control.name,
                                    control.kind === "number"
                                      ? text === ""
                                        ? undefined
                                        : Number(text)
                                      : text,
                                  )
                                }
                              />
                            </span>
                          </Field>
                        )
                      }}
                    </For>
                  </fieldset>
                </Show>
              </section>
              <Show when={editor().trace}>
                {(trace) => (
                  <section
                    id={traceId}
                    class="playground-panel"
                    aria-label={labels.exampleTrace}
                    hidden={activePanel() !== "trace"}
                  >
                    <Show when={activePanel() === "trace"}>
                      <Show
                        when={trace()().length > 0}
                        fallback={<p class="playground-trace-empty">{labels.exampleTraceEmpty}</p>}
                      >
                        <ol class="playground-trace" aria-label={labels.exampleTrace} tabindex="0">
                          <For each={trace()()}>
                            {(event) => (
                              <li>
                                <span>{event.label}</span>
                                <Show when={event.values}>
                                  {(values) => (
                                    <code>
                                      {values()[0]} → {values()[1]}
                                    </code>
                                  )}
                                </Show>
                                <small>{event.detail}</small>
                              </li>
                            )}
                          </For>
                        </ol>
                      </Show>
                    </Show>
                  </section>
                )}
              </Show>
            </>
          )}
        </Show>
      </Slot>
    </>
  )
  const workspace = () => (
    <div
      ref={surface}
      class="example-playground"
      data-docs-example-view={view() === "code" ? "code" : undefined}
      data-docs-example-settled={props.slots?.workspace || props.slots?.preview ? "" : undefined}
      data-docs-preview-layout={options?.layout}
      data-docs-preview-tokens={options?.tokens ? "" : undefined}
      data-docs-preview-tools={tools ? "" : undefined}
      data-docs-preview-narrow={width() ? "" : undefined}
      data-docs-preview-mode={mode()}
      style={{
        "--docs-preview-background": options?.tokens?.background,
        "--docs-preview-foreground": options?.tokens?.foreground,
        "--docs-preview-min-height": options?.tokens?.minHeight,
        "--docs-preview-inset": options?.tokens?.inset,
      }}
    >
      <Slot region="workspace">
        {toolbar()}
        {tabs() ? (
          <>
            <TabsPanel value="preview" keepMounted>
              {preview()}
            </TabsPanel>
            <TabsPanel value="code">{sourcePanel()}</TabsPanel>
          </>
        ) : (
          <>
            {layout !== "code" && preview()}
            {hasCode() && sourcePanel()}
          </>
        )}
      </Slot>
    </div>
  )
  return (
    <>
      {tabs() ? (
        <Tabs
          value={view()}
          activation="manual"
          onValueChange={(next) => {
            if (next === null || next === view()) return
            sizeMotion.beforeChange(true)
            if (next === "code") setPanel([])
            setView(next)
          }}
        >
          {workspace()}
        </Tabs>
      ) : (
        workspace()
      )}
    </>
  )
}

function Playground(
  props: PreviewOptions & {
    group: ReturnType<typeof createPlaygroundGroup>
    host: HTMLElement
    context?: import("@docs-sdk-dev/core/context").ContextController
    register?: RegisterPlayground
    name: string
    load?: Loader
    foreign?: string
    controls?: ExampleControls
    files: readonly ExampleSource[]
    setup?: ExampleSetup
    component?: () => Promise<Record<string, unknown>>
  },
) {
  const labels = readClientLabels()
  const [example, setExample] = createSignal<Example>()
  const [error, setError] = createSignal(false)
  // With controls, the component itself renders with the reader's props, starting from the example's own.
  const shared = untrack(() =>
    props.controls && props.preview?.group
      ? props.group(props.preview.group, props.controls)
      : undefined,
  )
  const behavior = createPlaygroundBehavior(() => props.controls, shared)
  const { values } = behavior
  const traceEnabled = untrack(
    () => props.controls?.trace === true && props.controls.props.length > 0,
  )
  const [trace, setTrace] = createSignal<TraceEntry[]>([])
  const append = (event: TraceEntry) => setTrace((current) => [event, ...current.slice(0, 39)])
  let previewRoot: HTMLDivElement | undefined
  if (traceEnabled) {
    onCleanup(
      observe(
        ({ component, label, key, previous, value, reason, source }) => {
          append({
            label: (label || component) + " · " + key,
            detail: reason + " · " + source,
            values: [traceValue(previous), traceValue(value)],
          })
        },
        { within: () => previewRoot },
      ),
    )
  }
  const set: typeof behavior.set = (name, value) => {
    const previous = values()[name]
    const accepted = behavior.set(name, value)
    if (traceEnabled && accepted && !Object.is(previous, value))
      append({
        label: labels.props + " · " + name,
        detail: "set",
        values: [traceValue(previous), traceValue(value)],
      })
    return accepted
  }
  const reset = () => {
    behavior.reset()
    if (traceEnabled) append({ label: labels.resetProps, detail: "reset" })
  }
  // Registration belongs to this mounted example. The behavior reads current controls independently.
  const unregister = untrack(() => {
    if (props.register && props.controls && (props.component || props.foreign))
      return props.register({
        name: props.name,
        active: () => !!example(),
        controls: props.controls.props,
        behavior: { values, set, reset },
      })
  })
  if (unregister) onCleanup(unregister)
  let disposed = false
  onCleanup(() => {
    disposed = true
  })
  onSettled(() => {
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
    void loaded
      .then((module) => {
        if (!disposed) setExample(() => module.default)
      })
      .catch(() => {
        if (!disposed) setError(true)
      })
  })
  const preview = () => (
    <div
      class="example-body"
      ref={(element) => {
        previewRoot = element
      }}
      data-agent-confirm={props.name}
      data-docs-example-ready={example() && !props.foreign ? "" : undefined}
      data-docs-example-settled={error() ? "" : undefined}
      aria-live="polite"
      aria-busy={!example() && !error() ? "true" : "false"}
    >
      {(() => {
        const Component = example()
        if (Component) return Component(props.context ? { docsContext: props.context } : undefined)
        if (!error()) return labels.exampleLoading
        return <Button onClick={() => location.reload()}>{labels.retryExample}</Button>
      })()}
    </div>
  )
  const editor = () =>
    props.controls?.props.length
      ? { controls: props.controls, trace: traceEnabled ? trace : undefined, values, set, reset }
      : undefined
  return (
    <>
      {editor() || props.files.length || props.setup || props.preview || props.slots ? (
        <ExampleWorkspace
          host={props.host}
          editor={editor()}
          preview={props.preview}
          slots={props.slots}
          files={props.files}
          setup={props.setup}
        >
          {preview()}
        </ExampleWorkspace>
      ) : (
        preview()
      )}
    </>
  )
}

/** Keep a context-bound framework island inside the same availability boundary as Solid playgrounds. */
function FrameworkExample(props: {
  moduleKey: string
  context?: import("@docs-sdk-dev/core/context").ContextController
  inputs?: Record<string, unknown>
}) {
  const labels = readClientLabels()
  const [failed, setFailed] = createSignal(false)
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  let surface!: HTMLDivElement
  onSettled(() => {
    void import("./components.tsx")
      .then((module) => {
        if (!controller.signal.aborted)
          module.mount(
            controller.signal,
            surface,
            () => untrack(() => props.context),
            undefined,
            undefined,
            () => {
              setFailed(true)
            },
          )
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setFailed(true)
          console.error("Could not load the example adapter.", error)
        }
      })
  })
  return (
    <div ref={surface} data-docs-example-settled={failed() ? "" : undefined}>
      <div
        data-docs-island=""
        data-docs-component={props.moduleKey}
        data-docs-props={JSON.stringify(props.inputs ?? {})}
      />
      <Show when={failed()}>
        <Button onClick={() => location.reload()}>{labels.retryExample}</Button>
      </Show>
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
      onError: (error) => {
        surface.dataset.docsExampleSettled = ""
        console.error("Could not mount the resource preview.", error)
      },
    },
  )
}
function mountVariants(
  element: HTMLElement,
  variants: WebVariant[],
  slots: PreviewSlots | undefined,
  group: ReturnType<typeof createPlaygroundGroup>,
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
  const frame = element.parentElement?.closest("[data-docs-stable-example]")
  const fallback = [element.previousElementSibling, frame?.previousElementSibling].find((sibling) =>
    sibling?.matches("[data-docs-example-fallback]"),
  ) as HTMLElement | undefined
  const initialFallback = fallback?.innerHTML
  // When returning to the server-selected variant keep the published anchors and renderer markup.
  const initial =
    element.dataset.docsExampleContext &&
    resolveContext(variants, JSON.parse(element.dataset.docsExampleContext))
  const original = initial && initial.status === "exact" ? initial.value : undefined
  const axis = variants.find((item) => item.preview?.localDimension)?.preview?.localDimension
  const dimension = axis && !placement?.locked?.includes(axis) ? axis : undefined
  const [choice, setChoice] = createSignal<string>()
  const [items, setItems] = createSignal<{ label: string; value: string }[]>([])
  let inherited: Record<string, string> = {}
  let local: string | undefined
  function refresh(context: Record<string, string>) {
    inherited = context
    if (!dimension) return select(context)
    const choices = scoped?.choices(dimension) ?? []
    const candidates = [...new Set(variants.flatMap((item) => item.context[dimension] ?? []))]
    const available = candidates.filter(
      (value) =>
        supportedChoice(dimension, value) &&
        resolveContext(variants, { ...context, [dimension]: value }).status === "exact",
    )
    if (local && !available.includes(local)) local = undefined
    setItems(
      available.map((value) => ({
        value,
        label: choices.find((item) => item.value === value)?.label ?? value,
      })),
    )
    setChoice(local ?? context[dimension])
    select(local ? { ...context, [dimension]: local } : context)
  }
  if (dimension) {
    const picker = document.createElement("div")
    picker.className = "playground-dimension"
    element.before(picker)
    const label =
      scoped?.current()?.state.definitions.find((item) => item.name === dimension)?.label ??
      dimension
    const dispose = render(
      () => (
        <Show when={items().length > 1}>
          <Select
            items={items()}
            value={choice() ?? null}
            onValueChange={(value) => {
              if (value && items().some((item) => item.value === value)) {
                local = value
                refresh(inherited)
              }
            }}
          >
            <SelectTrigger aria-label={label} class="playground-file-trigger">
              <SelectValue />
            </SelectTrigger>
            <SelectContent
              class="playground-file-menu"
              data-docs-select-options=""
              align="end"
              sideOffset={6}
            >
              <SelectList />
            </SelectContent>
          </Select>
        </Show>
      ),
      picker,
    )
    signal.addEventListener(
      "abort",
      () => {
        dispose()
        picker.remove()
      },
      { once: true },
    )
  }
  let current: WebVariant | undefined
  let lifetime: AbortController | undefined
  function select(context: Record<string, string>) {
    const result = resolveContext(variants, context)
    const next = result.status === "exact" ? result.value : undefined
    if (lifetime && next === current) return
    if (next !== original) frame?.querySelector(":scope > [data-docs-example-prerender]")?.remove()
    lifetime?.abort()
    const controller = new AbortController()
    lifetime = controller
    current = next
    const scope =
      dimension && local
        ? {
            ...placement,
            values: { ...placement?.values, [dimension]: local },
          }
        : placement
    const localBridge: ContextBridge | undefined =
      bridge && ((name, _, signal) => bridge(name, scope, signal ?? controller.signal, identity))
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
      message.dataset.docsExampleSettled = ""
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
    if (
      variants.every(
        ({ fallbackHtml }) => fallbackHtml === element.dataset.docsExampleGroupFallback,
      )
    )
      host.dataset.docsExampleSharedFallback = ""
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
    if (next.preview) host.dataset.docsExamplePreview = JSON.stringify(next.preview)
    if (next.setup) host.dataset.docsExampleSetup = JSON.stringify(next.setup)
    element.append(host)
    if (next.resource) {
      const resource = next.resource
      const files: ExampleSource[] = [
        {
          file: next.source,
          async load(signal) {
            const response = await fetch(assetUrl(resource.source), { signal })
            if (!response.ok) throw new Error("Source unavailable")
            return response.text()
          },
        },
      ]
      const dispose = render(
        () => (
          <ExampleWorkspace
            host={element}
            slots={slots}
            preview={next.preview}
            files={files}
            setup={next.setup}
          >
            <div
              class="example-body"
              ref={(surface) => {
                void mountResource(surface, next, controller.signal, localBridge, scheduling).catch(
                  (error) => {
                    if (controller.signal.aborted) return
                    surface.dataset.docsExampleSettled = ""
                    console.error("Could not load the resource preview.", error)
                  },
                )
              }}
            />
          </ExampleWorkspace>
        ),
        host,
      )
      controller.signal.addEventListener("abort", dispose, { once: true })
    } else {
      host.dataset.docsExampleFiles = JSON.stringify(next.files ?? [next.source])
      mount(controller.signal, register, localBridge, element, scheduling, slots, group)
    }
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
  observeExampleContext(variantContextKeys(variants), bridge, signal, refresh, {
    identity,
    placement,
  })
}
/** Retire the inert server snapshot once the corresponding live surface has settled. */
function retireExamplePreview(element: HTMLElement, signal: AbortSignal) {
  const preview = element.parentElement?.querySelector(":scope > [data-docs-example-prerender]")
  if (!preview) return
  const live =
    "[data-docs-example-ready], [data-docs-mounted] [data-docs-component-root]:not(:empty), [data-docs-example-settled]"
  const observer = new MutationObserver(() => {
    if (!element.matches(live) && !element.querySelector(live)) return
    preview.remove()
    observer.disconnect()
    signal.removeEventListener("abort", stop)
  })
  const stop = () => observer.disconnect()
  observer.observe(element, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-docs-example-ready", "data-docs-mounted", "data-docs-example-settled"],
  })
  signal.addEventListener("abort", stop, { once: true })
}
export function mount(
  signal: AbortSignal,
  register?: RegisterPlayground,
  bridge?: ContextBridge,
  root: ParentNode = document,
  scheduling?: IslandScheduling,
  slots?: PreviewSlots,
  group = createPlaygroundGroup(),
) {
  for (const element of root.querySelectorAll<HTMLElement>("[data-docs-example]")) {
    if (element.closest("[data-docs-react-native]")) continue
    retireExamplePreview(element, signal)
    if (element.dataset.docsExampleVariants) {
      mountVariants(
        element,
        JSON.parse(element.dataset.docsExampleVariants),
        slots,
        group,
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
    const files = moduleSources(
      element.dataset.docsExampleFiles
        ? (JSON.parse(element.dataset.docsExampleFiles) as string[])
        : [],
    )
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
    const setup = element.dataset.docsExampleSetup
      ? (JSON.parse(element.dataset.docsExampleSetup) as ExampleSetup)
      : undefined
    const preview: ExamplePreview | undefined = element.dataset.docsExamplePreview
      ? (JSON.parse(element.dataset.docsExamplePreview) as ExamplePreview)
      : undefined
    const foreign = element.dataset.docsExampleIsland
    const workspaceHost = element.parentElement?.hasAttribute("data-docs-example-variants")
      ? element.parentElement
      : element
    if (load || foreign || preview?.layout === "code") {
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
          (effective) => {
            const available = resolveContext([{ context: required }], effective).status === "exact"
            if (!available)
              element.parentElement
                ?.querySelector(":scope > [data-docs-example-prerender]")
                ?.remove()
            setAvailable(available)
          },
          { identity, placement },
        )
      const requirements = Object.entries(required ?? {})
        .map(([key, value]) => key + "=" + value)
        .join(", ")
      function availableExample() {
        if (preview?.layout === "code")
          return (
            <ExampleWorkspace
              host={workspaceHost}
              preview={preview}
              slots={slots}
              files={files}
              setup={setup}
            >
              {null}
            </ExampleWorkspace>
          )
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
              "visible",
              lifetime.signal,
            )
          }
        }
        if (foreign && !controls) {
          const foreignPreview = () => <FrameworkExample moduleKey={foreign} context={context} />
          return files.length || setup || preview || slots ? (
            <ExampleWorkspace
              host={workspaceHost}
              preview={preview}
              slots={slots}
              files={files}
              setup={setup}
            >
              <div class="example-body">{foreignPreview()}</div>
            </ExampleWorkspace>
          ) : (
            foreignPreview()
          )
        }
        return (
          <Playground
            preview={preview}
            slots={slots}
            group={group}
            host={workspaceHost}
            context={context}
            register={register}
            name={name!}
            foreign={foreign}
            load={load}
            controls={foreign || component ? controls : undefined}
            component={component}
            files={files}
            setup={setup}
          />
        )
      }
      const dispose = render(
        () => (
          <Show
            when={available()}
            fallback={
              <p data-docs-example-settled="">
                {fill(readClientLabels().exampleRequires, { context: requirements })}
              </p>
            }
          >
            {availableExample()}
          </Show>
        ),
        element,
      )
      signal.addEventListener("abort", dispose, { once: true })
    } else {
      element.dataset.docsExampleSettled = ""
    }
  }
}
