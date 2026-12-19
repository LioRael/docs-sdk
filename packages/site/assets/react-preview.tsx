/** @jsxImportSource react */
import {
  createElement,
  useState,
  useId,
  useLayoutEffect,
  useEffect,
  useRef,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
  type CSSProperties,
} from "react"
import { createPortal } from "react-dom"
import { Button } from "@ui-sdk/react/button"
import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs"
import { Select, SelectContent, SelectList, SelectTrigger, SelectValue } from "@ui-sdk/react/select"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle"
import { observe } from "@ui-sdk/core/observe"
import type { ExampleSetup } from "@docs-sdk-dev/core"
import type { ContextController } from "@docs-sdk-dev/core/context"
import type { IslandLoader } from "@docs-sdk-dev/web/island-adapter"
import { readClientLabels } from "@docs-sdk-dev/web/client-labels"
import {
  mountPlayground,
  playgroundUsage,
  type createPlaygroundStore,
  type PlaygroundValue,
} from "@docs-sdk-dev/web/playground"
import { exampleSizeMotion, previewIconPaths } from "@docs-sdk-dev/web/internal/preview"
import { CopyCode } from "@docs-sdk-dev/react/copy"
import { ReactInstallation } from "./react-installation.tsx"
import { formatSource, type ExampleSource, type WebVariant } from "./example-runtime.ts"
import {
  pageContext,
  watchPackageManager,
  selectChoice,
  supportedChoice,
} from "./package-manager.ts"

type Store = ReturnType<typeof createPlaygroundStore>
export type Slots = import("@docs-sdk-dev/react/content/client").PreviewSlots
type Options = {
  host: HTMLElement
  variant: WebVariant
  context?: ContextController
  store: Store
  files: readonly ExampleSource[]
  load?: IslandLoader
  slots?: Slots
}

function Icon({ name }: { name: keyof typeof previewIconPaths | "reset" }) {
  const reset = name === "reset"
  return (
    <svg
      aria-hidden="true"
      width={reset ? 16 : 14}
      height={reset ? 16 : 14}
      viewBox={reset ? "0 0 16 16" : "0 0 24 24"}
      fill="none"
      stroke="currentColor"
      strokeWidth={reset ? 1.25 : 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={reset ? "M3 4v4h4m-4 0a5 5 0 1 1 1.5 3.6" : previewIconPaths[name]} />
    </svg>
  )
}

export function Picker({
  items,
  label,
  value,
  select,
  file,
}: {
  items: { value: string; label: string }[]
  label: string
  value?: string
  select(value: string): void
  file?: boolean
}) {
  return (
    <Select
      items={items}
      value={value ?? null}
      onValueChange={(next) => {
        if (typeof next === "string") select(next)
      }}
    >
      <SelectTrigger aria-label={label} className="playground-file-trigger">
        {file && <Icon name="file" />}
        <SelectValue />
      </SelectTrigger>
      <SelectContent
        className="playground-file-menu"
        data-docs-select-options=""
        align="end"
        sideOffset={6}
      >
        <SelectList />
      </SelectContent>
    </Select>
  )
}

function Example({ load, variant, files, context, store }: Options) {
  const host = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading")
  const [attempt, retry] = useState(0)
  const labels = readClientLabels()
  useLayoutEffect(() => {
    const node = host.current!
    const lifetime = new AbortController()
    let instance: ReturnType<typeof mountPlayground> | undefined
    const target = document.createElement("div")
    const isolated = variant.preview?.isolated
    const root = isolated ? (node.shadowRoot ?? node.attachShadow({ mode: "open" })) : node
    setStatus("loading")
    async function start() {
      if (!load) throw new Error("Missing preview module")
      const styles = isolated
        ? await Promise.all(
            files
              .filter((f) => /\.css$/i.test(f.file))
              .map(async (f) => {
                const style = document.createElement("style")
                style.textContent = await f.load(lifetime.signal)
                return style
              }),
          )
        : []
      if (lifetime.signal.aborted) return
      root.replaceChildren(...styles, target)
      instance = mountPlayground(target, {
        load,
        context,
        controls: variant.controls,
        theme: isolated ? undefined : variant.preview?.theme,
        store,
        onReady: () => setStatus("ready"),
        onError: () => setStatus("error"),
      })
    }
    void start().catch(() => {
      if (!lifetime.signal.aborted) setStatus("error")
    })
    return () => {
      lifetime.abort()
      instance?.dispose()
      root.replaceChildren()
    }
  }, [load, context, variant, store, files, attempt])
  return (
    <div
      className="example-body"
      aria-busy={status === "loading"}
      data-agent-confirm={variant.id}
      data-docs-example-ready={status === "ready" ? "" : undefined}
      data-docs-example-settled={status === "error" ? "" : undefined}
    >
      <div ref={host} />
      {status === "loading" && <span role="status">{labels.exampleLoading}</span>}
      {status === "error" && (
        <Button data-docs-example-error="" onClick={() => retry((v) => v + 1)}>
          {labels.retryExample}
        </Button>
      )}
    </div>
  )
}

function Installation({ setup, host }: { setup: ExampleSetup; host: HTMLElement }) {
  const labels = readClientLabels()
  const [manager, setManager] = useState(() => pageContext().packageManager ?? "npm")
  const [section] = useState(() => document.createElement("section"))
  const [anchor] = useState(() => {
    const next = host.closest("[data-docs-example-frame]")?.nextElementSibling
    return (
      next?.getAttribute("data-docs-example-installation") ||
      (document.getElementById("installation") ? undefined : "installation")
    )
  })
  useLayoutEffect(() => {
    const lifetime = new AbortController()
    section.dataset.docsExampleInstallation = ""
    const frame = host.closest("[data-docs-example-frame]")
    const next = frame?.nextElementSibling
    if (next?.hasAttribute("data-docs-example-installation")) next.replaceWith(section)
    else frame?.after(section)
    watchPackageManager(() => setManager(pageContext().packageManager ?? "npm"), lifetime.signal)
    return () => {
      lifetime.abort()
      section.remove()
    }
  }, [host, section])
  return createPortal(
    <ReactInstallation
      setup={setup}
      labels={labels}
      anchor={anchor}
      manager={manager}
      linkHeading={
        document.documentElement.hasAttribute("data-docs-islands-theme") &&
        document.documentElement.dataset.docsHeadingAnchors !== "off"
      }
      available={(name) => supportedChoice("packageManager", name)}
      select={(value) => {
        selectChoice("packageManager", value)
        setManager(value)
      }}
    />,
    section,
  )
}

export function Workspace(options: Options) {
  const { variant, store, host, slots } = options
  const { preview, controls } = variant
  const labels = readClientLabels()
  const values = useSyncExternalStore(store.subscribe, store.values, store.serverSnapshot)
  const layout = preview?.layout ?? "tabs"
  const tools = layout !== "code" && preview?.tools
  const hasEditor = layout !== "code" && !!controls?.props.length
  const surface = useRef<HTMLDivElement>(null)
  const motion = useRef<ReturnType<typeof exampleSizeMotion> | undefined>(undefined)
  const [narrow, setNarrow] = useState(false)
  const [mode, setMode] = useState<"light" | "dark">()
  const [fullscreen, setFullscreen] = useState(false)
  const [panel, setPanel] = useState<string>()
  const [trace, setTrace] = useState<string[]>([])
  const [file, selectFile] = useState<string>()
  const [view, setView] = useState(
    layout === "code" || (layout === "tabs" && host.hasAttribute("data-docs-example-code-open"))
      ? "code"
      : "preview",
  )
  const usage =
    controls && preview?.importFrom && playgroundUsage(controls, values, preview.importFrom)
  const files = useMemo(
    () =>
      layout === "preview"
        ? []
        : usage
          ? [
              {
                file: options.files.some((f) => f.file === "Usage.tsx")
                  ? "preview/Usage.tsx"
                  : "Usage.tsx",
                load: async () => usage,
              },
              ...options.files,
            ]
          : options.files,
    [usage, layout, options.files],
  )
  const tabs = layout === "tabs" && files.length > 0
  const selected = files.find((f) => f.file === file) ?? files[0]
  const source = !tabs || view === "code" ? selected : undefined
  const [result, setResult] = useState<{
    source: ExampleSource
    code?: string
    formatted?: Awaited<ReturnType<typeof formatSource>>
  }>()
  const code = source && result?.source === source ? result : undefined
  const id = useId()
  function append(entry: string) {
    setTrace((entries) => [entry, ...entries.slice(0, 39)])
  }
  useLayoutEffect(() => {
    const size = exampleSizeMotion(host)
    motion.current = size
    const sync = () => setFullscreen(document.fullscreenElement === surface.current)
    document.addEventListener("fullscreenchange", sync)
    const stop = controls?.trace
      ? observe(({ component, key, reason }) => append(component + " · " + key + " · " + reason), {
          within: () => surface.current?.querySelector<HTMLElement>(".example-body") ?? undefined,
        })
      : undefined
    return () => {
      size.dispose()
      stop?.()
      document.removeEventListener("fullscreenchange", sync)
    }
  }, [host, controls])
  useEffect(() => {
    if (!source) return
    const controller = new AbortController()
    const { signal } = controller
    void source
      .load(signal)
      .then(async (code) => {
        if (signal.aborted) return
        const formatted = await formatSource(code, source.file, signal)
        if (!signal.aborted) setResult({ source, code, formatted })
      })
      .catch(() => {
        if (!signal.aborted) setResult({ source })
      })
    return () => controller.abort()
  }, [source])
  function toggleFullscreen() {
    if (!document.fullscreenEnabled) return
    void (fullscreen ? document.exitFullscreen() : surface.current!.requestFullscreen()).catch(() =>
      setFullscreen(false),
    )
  }
  function set(name: string, value: PlaygroundValue) {
    if (store.set(name, value) && controls?.trace)
      append(labels.props + " · " + name + " · " + String(value))
  }
  function reset() {
    store.reset()
    if (controls?.trace) append(labels.resetProps)
  }
  function selectPanel(value?: string) {
    motion.current?.beforeChange()
    setPanel(value)
  }
  function selectView(value: string) {
    motion.current?.beforeChange(true)
    host.toggleAttribute("data-docs-example-code-open", value === "code")
    setView(value)
  }
  function slot(region: keyof Slots, children: ReactNode): ReactNode {
    const Custom = slots?.[region]
    if (!Custom) return children
    return createElement(Custom, {
      name: variant.id,
      controls,
      values: store.values,
      set,
      reset,
      children,
      parts: region === "workspace" ? parts : undefined,
      files: files.map((f) => f.file),
      file: () => selected?.file,
      selectFile,
      code: () => code?.code,
      narrow: () => narrow,
      setNarrow,
      mode: () => mode,
      setMode,
      fullscreen: () => fullscreen,
      toggleFullscreen,
      panel: () => panel,
      selectPanel,
      view: () => view,
      selectView,
    })
  }
  function title(path: string) {
    const name = path.split("/").at(-1)!
    return files.filter((f) => f.file.split("/").at(-1) === name).length > 1 ? path : name
  }
  const parts = {
    toolbar: () =>
      slot(
        "toolbar",
        (files.length > 0 || tools || hasEditor) && (
          <div className="playground-toolbar">
            {tabs && (
              <TabsList aria-label={labels.exampleViews} className="playground-views">
                <TabsTab value="preview" className="docs-frame-tab">
                  {labels.examplePreview}
                </TabsTab>
                <TabsTab value="code" className="docs-frame-tab">
                  {labels.exampleCode}
                </TabsTab>
                <TabsIndicator />
              </TabsList>
            )}
            {tools && view === "preview" && (
              <>
                <Button
                  className="playground-tool"
                  aria-label={labels.exampleViewport}
                  aria-pressed={narrow}
                  onClick={() => setNarrow(!narrow)}
                >
                  <Icon name="viewport" />
                </Button>
                <Button
                  className="playground-tool"
                  aria-label={labels.appearance}
                  aria-pressed={mode === "dark"}
                  onClick={() =>
                    setMode(
                      (mode ?? getComputedStyle(surface.current!).colorScheme) === "dark"
                        ? "light"
                        : "dark",
                    )
                  }
                >
                  <Icon name="appearance" />
                </Button>
                {document.fullscreenEnabled && (
                  <Button
                    className="playground-tool"
                    aria-label={labels.exampleFullscreen}
                    aria-pressed={fullscreen}
                    onClick={toggleFullscreen}
                  >
                    <Icon name="fullscreen" />
                  </Button>
                )}
              </>
            )}
            {hasEditor && view === "preview" && (
              <div className="playground-editor-actions">
                <ToggleGroup
                  className="playground-panel-toggles"
                  aria-label={labels.exampleTraceTools}
                  value={panel ? [panel] : []}
                  onValueChange={(items) => selectPanel(items[0])}
                >
                  <Toggle
                    value="props"
                    className="playground-tool"
                    aria-expanded={panel === "props"}
                    aria-controls={id + "props"}
                  >
                    <Icon name="props" />
                    {labels.props}
                  </Toggle>
                  {controls.trace && (
                    <Toggle
                      value="trace"
                      className="playground-tool"
                      aria-expanded={panel === "trace"}
                      aria-controls={id + "trace"}
                    >
                      <Icon name="trace" />
                      {labels.exampleTrace}
                    </Toggle>
                  )}
                </ToggleGroup>
                <Button className="playground-tool" aria-label={labels.resetProps} onClick={reset}>
                  <Icon name="reset" />
                </Button>
              </div>
            )}
            {source && (
              <div className="playground-source-actions">
                {files.length > 1 ? (
                  <Picker
                    file
                    items={files.map(({ file }) => ({ value: file, label: title(file) }))}
                    label={labels.exampleSource}
                    value={source.file}
                    select={selectFile}
                  />
                ) : (
                  <span className="playground-filename">
                    <Icon name="file" />
                    {title(source.file)}
                  </span>
                )}
                {code?.code !== undefined && (
                  <CopyCode
                    icon
                    text={code.code}
                    label={labels.copyCode}
                    copied={labels.copied}
                    failed={labels.copyFailed}
                  />
                )}
              </div>
            )}
          </div>
        ),
      ),
    preview: () => layout !== "code" && slot("preview", <Example {...options} />),
    controls: () =>
      hasEditor &&
      slot(
        "controls",
        <>
          <section
            id={id + "props"}
            className="playground-panel"
            aria-label={labels.props}
            hidden={panel !== "props"}
          >
            {panel === "props" && (
              <fieldset className="playground-controls">
                <legend className="visually-hidden">{labels.props}</legend>
                {controls.props.map((control) => {
                  const { name, kind } = control
                  const value = values[name]
                  const change = (value: PlaygroundValue) => set(name, value)
                  if (kind === "boolean")
                    return (
                      <label key={name} className="playground-row">
                        <span className="playground-prop-name">{name}</span>
                        <span className="playground-prop-value">
                          <Switch checked={value === true} onCheckedChange={change}>
                            <SwitchThumb />
                          </Switch>
                        </span>
                      </label>
                    )
                  if (kind === "select")
                    return (
                      <div key={name} className="playground-row">
                        <span className="playground-prop-name">{name}</span>
                        <span className="playground-prop-value">
                          <Picker
                            items={(control.options ?? []).map((value) => ({
                              value,
                              label: value,
                            }))}
                            label={name}
                            value={typeof value === "string" ? value : undefined}
                            select={change}
                          />
                        </span>
                      </div>
                    )
                  return (
                    <Field key={name} className="playground-row">
                      <FieldLabel className="playground-prop-name">{name}</FieldLabel>
                      <span className="playground-prop-value">
                        <Input
                          type={kind === "number" ? "number" : "text"}
                          value={value === undefined ? "" : String(value)}
                          onValueChange={(text) =>
                            change(
                              kind === "number" ? (text === "" ? undefined : Number(text)) : text,
                            )
                          }
                        />
                      </span>
                    </Field>
                  )
                })}
              </fieldset>
            )}
          </section>
          {controls.trace && (
            <section
              id={id + "trace"}
              className="playground-panel"
              aria-label={labels.exampleTrace}
              hidden={panel !== "trace"}
            >
              {trace.length ? (
                <ol className="playground-trace">
                  {trace.map((entry, i) => (
                    <li key={trace.length - i}>{entry}</li>
                  ))}
                </ol>
              ) : (
                <p className="playground-trace-empty">{labels.exampleTraceEmpty}</p>
              )}
            </section>
          )}
        </>,
      ),
    code: () =>
      files.length > 0 &&
      slot(
        "code",
        source && (
          <div className="playground-code">
            {code?.formatted ? (
              <pre
                tabIndex={0}
                data-docs-example-source=""
                data-highlighted={code.formatted.highlighted ? "" : undefined}
                style={{ "--docs-line-digits": code.formatted.digits + "ch" } as CSSProperties}
              >
                <code dangerouslySetInnerHTML={{ __html: code.formatted.code }} />
              </pre>
            ) : (
              <p className="playground-code-status" role="status">
                {code ? labels.exampleSourceFailed : labels.exampleLoading}
              </p>
            )}
          </div>
        ),
      ),
  }
  const workspace = (
    <div
      ref={surface}
      className="example-playground"
      data-docs-example-view={view === "code" ? "code" : undefined}
      data-docs-example-settled={slots?.workspace || slots?.preview ? "" : undefined}
      data-docs-preview-layout={preview?.layout}
      data-docs-preview-tools={tools ? "" : undefined}
      data-docs-preview-tokens={preview?.tokens ? "" : undefined}
      data-docs-preview-narrow={narrow ? "" : undefined}
      data-docs-preview-mode={mode}
      style={
        {
          "--docs-preview-background": preview?.tokens?.background,
          "--docs-preview-foreground": preview?.tokens?.foreground,
          "--docs-preview-inset": preview?.tokens?.inset,
          "--docs-preview-min-height": preview?.tokens?.minHeight,
        } as CSSProperties
      }
    >
      {slot(
        "workspace",
        <>
          {parts.toolbar()}
          {tabs ? (
            <>
              <TabsPanel value="preview" keepMounted>
                {parts.preview()}
                {parts.controls()}
              </TabsPanel>
              <TabsPanel value="code">{parts.code()}</TabsPanel>
            </>
          ) : (
            <>
              {parts.preview()}
              {parts.controls()}
              {parts.code()}
            </>
          )}
        </>,
      )}
    </div>
  )
  return (
    <>
      {tabs ? (
        <Tabs
          activation="manual"
          value={view}
          onValueChange={(v) => {
            if (v) selectView(v)
          }}
        >
          {workspace}
        </Tabs>
      ) : (
        workspace
      )}
      {variant.setup && <Installation setup={variant.setup} host={host} />}
    </>
  )
}
