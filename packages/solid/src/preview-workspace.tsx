import { playgroundUsage } from "@docs-sdk-dev/web/playground"
import type { PreviewSlots } from "./playground.js"
import {
  createEffect,
  createMemo,
  Errored,
  createSignal,
  createUniqueId,
  For,
  Show,
  onCleanup,
  untrack,
} from "solid-js"
import { Portal, type JSX } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from "@ui-sdk/solid/tabs"
import { CopyCodeIcon } from "@docs-sdk-dev/solid/internal/copy-icon"
import { Toggle, ToggleGroup } from "@ui-sdk/solid/toggle"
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
import type { ExamplePreview, ExampleControls } from "@docs-sdk-dev/core"
import { exampleSizeMotion } from "@docs-sdk-dev/web/internal/preview"
import { readClientLabels } from "@docs-sdk-dev/web/client-labels"
import { ExampleToolIcon, ExampleResetIcon } from "@docs-sdk-dev/solid/internal/preview-icons"

type Value = import("@docs-sdk-dev/web/playground").PlaygroundValue
type ExampleSource = { file: string; load(signal: AbortSignal): Promise<string> }

type TraceEntry = { label: string; detail: string; values?: [string, string] }

type ExampleEditor = {
  trace?(): TraceEntry[]
  controls: ExampleControls
  values(): Record<string, Value>
  set(name: string, value: Value): void
  reset(): void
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

export function PreviewWorkspace(
  props: PreviewOptions & {
    host: HTMLElement
    editor?: ExampleEditor
    files: readonly ExampleSource[]
    formatSource?(
      code: string,
      file: string,
      signal: AbortSignal,
    ): Promise<{ code: string; digits: number; highlighted: boolean }>
    setup?(): void
    children: JSX.Element
  },
) {
  const labels = readClientLabels()
  untrack(() => {
    props.setup?.()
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
  if ((tools || untrack(() => props.slots)) && document.fullscreenEnabled) {
    const sync = () => setFullscreen(document.fullscreenElement === surface)
    document.addEventListener("fullscreenchange", sync)
    onCleanup(() => document.removeEventListener("fullscreenchange", sync))
  }
  function toggleFullscreen() {
    if (!document.fullscreenEnabled) return
    const request = fullscreen() ? document.exitFullscreen() : surface.requestFullscreen()
    void request.catch(() => setFullscreen(false))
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
    formatted?: { code: string; digits: number }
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
          const formatted = await props.formatSource?.(code, selected.file, lifetime.signal)
          if (lifetime.signal.aborted) return
          const prepared = {
            source: selected,
            code,
            formatted,
            highlighted: formatted?.highlighted,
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
        parts={
          slot.region === "workspace"
            ? {
                toolbar,
                preview: () => layout !== "code" && body(),
                controls: () => layout !== "code" && controls(),
                code: () => hasCode() && sourcePanel(),
              }
            : undefined
        }
        controls={props.editor?.controls}
        values={() => props.editor?.values() ?? {}}
        set={(key, value) => props.editor?.set(key, value)}
        reset={() => props.editor?.reset()}
        files={files().map((item) => item.file)}
        file={() => selectedFile()?.file}
        selectFile={setFile}
        code={() => code()?.code}
        view={view}
        narrow={width}
        setNarrow={setWidth}
        mode={mode}
        setMode={setMode}
        fullscreen={fullscreen}
        toggleFullscreen={toggleFullscreen}
        panel={activePanel}
        selectPanel={(next) => setPanel(next ? [next] : [])}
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
                onClick={toggleFullscreen}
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
  const body = () => (
    <Slot region="preview">
      <Errored
        fallback={(_, retry) => (
          <Button data-docs-example-error="" data-docs-example-settled="" onClick={() => retry()}>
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
  )
  const controls = () => (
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
                              <SelectLabel class="playground-prop-name">{control.name}</SelectLabel>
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
  )
  const preview = () => (
    <>
      {body()}
      {controls()}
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
