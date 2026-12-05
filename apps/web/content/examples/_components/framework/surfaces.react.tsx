/** @jsxImportSource react */
"use client"

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { DocsProvider, ThemeSwitcher } from "@docs-sdk-dev/react/client"
import { createDocumentNavigationActions } from "@docs-sdk-dev/web/agent"
import { createAppearance } from "@docs-sdk-dev/web/appearance"
import {
  ApiReference,
  Callout,
  Cards,
  FileList,
  FileTree,
  Heading,
  Media,
  MediaZoom,
  Reference,
  ReferencePreview,
  Steps,
  TypeTable,
  createFileTreeBehavior,
  createReferenceBehavior,
  useApiRequestBehavior,
} from "@docs-sdk-dev/react/content/client"
import { DimensionSelect } from "@docs-sdk-dev/react/dimension-picker"
import { Document } from "@docs-sdk-dev/react/document/client"
import {
  Breadcrumb,
  Navigation,
  Pagination,
  createNavigationBehavior,
} from "@docs-sdk-dev/react/navigation"
import { InteractiveNavigationTree } from "@docs-sdk-dev/react/navigation-tree"
import { Outline } from "@docs-sdk-dev/react/outline"
import { Reading, createReadingPreferences } from "@docs-sdk-dev/react/reading"
import { SectionSearch, useSearchBehavior } from "@docs-sdk-dev/react/search"
import type { Context } from "@docs-sdk-dev/core"
import {
  framework,
  codeBlock,
  tabs,
  view,
  openRuntime,
  exampleDimensions,
  exampleContext,
  type PreviewContextProps,
  requestText,
} from "./surface-data"
import "./demo.css"

export function CalloutExample() {
  return (
    <div className="framework-demo">
      <Callout.Root>
        <Callout.Title>Keep artifact URLs stable</Callout.Title>
        <Callout.Content>
          Readers resolve the Markdown path recorded in the manifest.
        </Callout.Content>
      </Callout.Root>
    </div>
  )
}

export function HeadingExample() {
  return (
    <div className="framework-demo">
      <Heading.Root anchor="published-artifacts-demo" depth={3}>
        Published artifacts
      </Heading.Root>
      <Heading.Anchor anchor="published-artifacts-demo">Link to published artifacts</Heading.Anchor>
    </div>
  )
}

export function CardsExample() {
  return (
    <div className="framework-demo">
      <Cards.Root>
        <Cards.Item>
          <Cards.Link href={codeBlock}>Code Block</Cards.Link>
          <p>Show the source of a single file.</p>
        </Cards.Item>
        <Cards.Item>
          <Cards.Link href={tabs}>Tabs</Cards.Link>
          <p>Group alternative instructions.</p>
        </Cards.Item>
      </Cards.Root>
    </div>
  )
}

export function TypeTableExample() {
  return (
    <div className="framework-demo">
      <TypeTable.Root role="table">
        <caption>Example request options</caption>
        <TypeTable.Header>
          <TypeTable.Row role="row">
            <TypeTable.HeaderCell scope="col" role="columnheader">
              Option
            </TypeTable.HeaderCell>
            <TypeTable.HeaderCell scope="col" role="columnheader">
              Type
            </TypeTable.HeaderCell>
            <TypeTable.HeaderCell scope="col" role="columnheader">
              Description
            </TypeTable.HeaderCell>
          </TypeTable.Row>
        </TypeTable.Header>
        <TypeTable.Body>
          <TypeTable.Row role="row">
            <TypeTable.HeaderCell scope="row" role="rowheader" data-docs-type-field="name">
              <code>signal</code>
            </TypeTable.HeaderCell>
            <TypeTable.Cell role="cell" data-docs-type-field="type">
              <code>AbortSignal</code>
            </TypeTable.Cell>
            <TypeTable.Cell role="cell" data-docs-type-field="description">
              Cancels a pending request.
            </TypeTable.Cell>
          </TypeTable.Row>
        </TypeTable.Body>
      </TypeTable.Root>
    </div>
  )
}

export function MediaExample() {
  return (
    <div className="framework-demo">
      <Media.Root>
        <Media.Image
          src="/docs-sdk-icon.png"
          alt="Docs SDK app icon"
          width={64}
          height={64}
          loading="lazy"
        />
        <Media.Caption>The Docs SDK app icon.</Media.Caption>
      </Media.Root>
    </div>
  )
}

export function FileListExample() {
  return (
    <div className="framework-demo">
      <FileList.Root>
        <FileList.Node>
          <FileList.Branch open>
            <FileList.Label>content</FileList.Label>
            <FileList.Children>
              <FileList.Node>
                <code>docs.config.ts</code>
              </FileList.Node>
            </FileList.Children>
          </FileList.Branch>
        </FileList.Node>
      </FileList.Root>
    </div>
  )
}

export function MediaZoomExample() {
  return (
    <div className="framework-demo">
      <MediaZoom.Root>
        <MediaZoom.Trigger>Enlarge app icon</MediaZoom.Trigger>
        <MediaZoom.Preview className="framework-overlay">
          <MediaZoom.Title>Docs SDK app icon</MediaZoom.Title>
          <img src="/docs-sdk-icon.png" alt="Docs SDK app icon" width="100" height="100" />
          <MediaZoom.Close>Close</MediaZoom.Close>
        </MediaZoom.Preview>
      </MediaZoom.Root>
    </div>
  )
}

export function ReferenceLinkExample() {
  return (
    <div className="framework-demo">
      <Reference.Link href={codeBlock}>Compose a Code Block</Reference.Link>
    </div>
  )
}

export function ApiReferenceExample() {
  return (
    <div className="framework-demo">
      <ApiReference.Endpoint aria-label="Read the manifest">
        <Heading.Root depth={3} anchor="api-example-endpoint">
          GET /manifest.json
        </Heading.Root>
        <ApiReference.Parameter>
          <FieldLabel>Accept</FieldLabel>
          <ApiReference.Control value="application/json" readOnly />
        </ApiReference.Parameter>
      </ApiReference.Endpoint>
    </div>
  )
}

export function NavigationTreeExample() {
  return (
    <div className="framework-demo framework-navigation-tree">
      <InteractiveNavigationTree
        view={view}
        label="Component reference example"
        documentKey="framework/components/code/code-block"
      />
    </div>
  )
}

export function DocumentNavigationExample() {
  const state = createNavigationBehavior(view, "framework/components/code/code-block")
  return (
    <div className="framework-demo">
      <Navigation.Root aria-label="Example navigation">
        <Navigation.Tree state={state} />
      </Navigation.Root>
      <Breadcrumb label="Reference breadcrumb" state={state} />
      <Pagination label="Adjacent component" state={state} />
    </div>
  )
}

export function OutlineExample() {
  const entry = { anchor: "reference-outline-target", text: "Publication manifest", level: 3 }
  return (
    <div className="framework-demo">
      <Outline.Root aria-label="Example outline">
        <Outline.List>
          <Outline.Item>
            <Outline.Label entry={entry} />
          </Outline.Item>
        </Outline.List>
      </Outline.Root>
      <Heading.Root anchor={entry.anchor} depth={3}>
        {entry.text}
      </Heading.Root>
    </div>
  )
}

export function PreviewLabel(props: { label: string }) {
  return (
    <div className="framework-demo">
      <Reference.Link href={framework}>{props.label || "Read the framework guide"}</Reference.Link>
    </div>
  )
}

export function AgentActionsExample() {
  const [target, setTarget] = useState("No action has run.")
  const actions = createDocumentNavigationActions(
    () => [{ href: codeBlock, label: "Code Block", kind: "document" }],
    (route) => setTarget("Resolved " + route),
  )
  const open = (route: string) => {
    const outcome = actions.open(route)
    if (!outcome.ok) setTarget("Denied " + route)
  }
  return (
    <div className="framework-demo">
      <div className="framework-actions">
        <Button onClick={() => open(codeBlock)}>Open allowed target</Button>
        <Button onClick={() => open(tabs)}>Open unlisted target</Button>
      </div>
      <output>{target}</output>
    </div>
  )
}

export function StepsExample(props: { start?: number; firstTitle?: string }) {
  return (
    <div className="framework-demo">
      <Steps.Root start={Math.trunc(props.start ?? 1)}>
        <Steps.Item>
          <Steps.Title>{props.firstTitle ?? "Capture"}</Steps.Title>
          <p>Read the project inputs.</p>
        </Steps.Item>
        <Steps.Item>
          <Steps.Title>Publish</Steps.Title>
          <p>Write the documentation artifacts.</p>
        </Steps.Item>
      </Steps.Root>
    </div>
  )
}

const destinations = {
  Hosts: "/framework/hosts/",
  Components: "/framework/components/",
} as const

export function PlaygroundExample(props: {
  label: string
  destination: keyof typeof destinations
}) {
  return (
    <div className="framework-demo">
      <Reference.Link href={destinations[props.destination]}>
        {props.label || "Read the guide"}
      </Reference.Link>
    </div>
  )
}

export function ReadingProgressExample() {
  const viewport = useRef<HTMLElement>(null)
  const article = useRef<HTMLElement>(null)
  return (
    <div className="framework-demo">
      <Reading.Progress label="Example reading progress" article={article} viewport={viewport} />
      <section
        aria-label="Example scroll area"
        tabIndex={0}
        ref={viewport}
        className="framework-scroll"
      >
        <article ref={article}>
          <p>
            Capture maps each authored file or adapter record to an identity, title, and input
            revision.
          </p>
          <p>
            Compile runs templates and projections. The build reports malformed authoring inputs at
            their source location.
          </p>
          <p>
            Publish writes a revision with document paths, anchors, and a semantic index. A Reader
            resolves the identity against the manifest.
          </p>
          <p>
            The browser can then enhance selected controls, while the article remains readable on
            its own.
          </p>
        </article>
      </section>
    </div>
  )
}

const treeItems = [
  { value: "content", label: "content", children: [{ value: "guide", label: "guide.mdx" }] },
]

export function FileTreeExample() {
  const [file, setFile] = useState("None")
  const [tree] = useState(() => createFileTreeBehavior())
  return (
    <div className="framework-demo">
      <FileTree.Root
        aria-label="Example source files"
        items={treeItems}
        controller={tree}
        onAction={(value) => {
          if (value === "guide") setFile("guide.mdx")
        }}
      />
      <Button onClick={() => tree.reveal("guide")}>Reveal guide.mdx</Button>
      <output>Opened file {file}</output>
    </div>
  )
}

export function ReferencePreviewExample({ docsContext }: PreviewContextProps = {}) {
  const [excerpt, setExcerpt] = useState("Open the preview to read a section excerpt.")
  const pending = useRef<AbortController>(null)
  useEffect(() => () => pending.current?.abort(), [])
  async function load(open: boolean) {
    pending.current?.abort()
    pending.current = null
    if (!open) return
    const controller = new AbortController()
    const { signal } = controller
    pending.current = controller
    setExcerpt("Loading excerpt…")
    try {
      const runtime = await openRuntime(signal)
      const resolved = await createReferenceBehavior(runtime).resolve(
        {
          scope: "framework/components/code",
          id: "code-block",
          dimensions: exampleDimensions(),
        },
        exampleContext(docsContext),
      )
      const markdown = resolved.status === "exact" ? await resolved.value.preview() : undefined
      if (signal.aborted) return
      setExcerpt(
        typeof markdown === "string"
          ? (markdown.split("\n\n").find((part) => part.trim() && !part.startsWith("#")) ??
              "No excerpt")
          : "No excerpt",
      )
    } catch {
      if (!signal.aborted) setExcerpt("Excerpt unavailable.")
    }
  }
  return (
    <div className="framework-demo">
      <ReferencePreview.Root onOpenChange={load}>
        <ReferencePreview.Trigger>Preview Code Block</ReferencePreview.Trigger>
        <ReferencePreview.Content className="framework-overlay">
          <p>{excerpt}</p>
          <ReferencePreview.Close>Close preview</ReferencePreview.Close>
        </ReferencePreview.Content>
      </ReferencePreview.Root>
      <Reference.Link href={codeBlock}>Open Code Block</Reference.Link>
    </div>
  )
}

function requestManifest(input: RequestInfo | URL, init?: RequestInit) {
  if (new URL(String(input)).pathname !== "/manifest.json")
    throw new Error("Unexpected request path")
  return fetch(input, init)
}

export function ApiRequestExample() {
  const [data] = useState(() => ({
    method: "GET",
    server: globalThis.location?.origin ?? "",
    path: "/manifest.json",
    parameters: [],
    text: requestText,
  }))
  const { request, state } = useApiRequestBehavior(data, { fetch: requestManifest })
  return (
    <div className="framework-demo">
      <ApiReference.Request
        onSubmit={(event) => {
          event.preventDefault()
          void request.send()
        }}
      >
        <Button type="submit" disabled={state.pending}>
          Read manifest
        </Button>
      </ApiReference.Request>
      <ApiReference.Response aria-live="polite">
        {state.status || "GET /manifest.json"}
      </ApiReference.Response>
      {state.result && <pre>{state.result.body.slice(0, 600)}</pre>}
    </div>
  )
}

export function DimensionPickerExample() {
  const [selected, setSelected] = useState("react")
  const choices = [
    { value: "solid", label: "Solid", available: true, current: selected === "solid" },
    { value: "react", label: "React", available: true, current: selected === "react" },
  ]
  return (
    <div className="framework-demo">
      <DimensionSelect label="Example framework" choices={choices} select={setSelected} />
      <output>Framework {selected}</output>
    </div>
  )
}

export function ReadingPreferenceExample() {
  const [context, setContext] = useState<Context>({ mode: "quick" })
  const [behavior] = useState(() => {
    let current: Context = { mode: "quick" }
    const subscriptions = new Set<() => void>()
    return createReadingPreferences(
      { mode: { values: ["quick", "detailed"] } },
      {
        read: () => current,
        change(name, value) {
          current = { ...current, [name]: value }
          setContext(current)
          subscriptions.forEach((notify) => notify())
        },
        subscribe(_name, notify) {
          subscriptions.add(notify)
          return () => {
            subscriptions.delete(notify)
          }
        },
      },
    )
  })
  return (
    <div className="framework-demo">
      <Reading.Mode behavior={behavior} label="Reading mode" />
      <output>
        {context.mode === "quick"
          ? "Publish a revision."
          : "Publish the verified manifest, documents, and search index as one revision."}
      </output>
    </div>
  )
}

export function AppearanceExample() {
  const [preference] = useState(() => createAppearance())
  const { value } = useSyncExternalStore(
    preference.subscribe,
    preference.get,
    () => preference.initialState,
  )
  return (
    <div className="framework-demo">
      <ThemeSwitcher
        preference={preference}
        label="Example appearance"
        renderOption={(value) => value}
      />
      <output>Preference {value}</output>
    </div>
  )
}

function usePublicationSearch(limit: number, docsContext?: PreviewContextProps["docsContext"]) {
  const runtime = useRef<ReturnType<typeof openRuntime>>(null)
  const lifetime = useRef<AbortController>(null)
  useEffect(
    () => () => {
      lifetime.current?.abort()
      lifetime.current = null
      runtime.current = null
    },
    [],
  )
  return async (query: string, signal?: AbortSignal) => {
    const controller = (lifetime.current ??= new AbortController())
    runtime.current ??= openRuntime(controller.signal).catch((error) => {
      if (lifetime.current === controller) runtime.current = null
      throw error
    })
    return (await runtime.current).search(query, {
      signal,
      limit,
      context: exampleContext(docsContext),
    })
  }
}

export function SearchExample({ docsContext }: PreviewContextProps = {}) {
  const search = usePublicationSearch(6, docsContext)
  return (
    <div className="framework-demo">
      <SectionSearch
        label="Search the current publication"
        placeholder="Try document, rendering, or feedback"
        search={search}
        navigate={(route) => {
          location.href = route
        }}
      />
    </div>
  )
}

export function SearchTraceExample({ docsContext }: PreviewContextProps = {}) {
  const find = usePublicationSearch(5, docsContext)
  const [trace, setTrace] = useState<string[]>(["idle"])
  const [selected, setSelected] = useState("")
  const search = useSearchBehavior({
    search: (text, { signal }) => find(text, signal),
    historyLimit: 5,
    select: (hit) => setSelected(hit.route),
  })
  useEffect(() => {
    setTrace((previous) =>
      previous.at(-1) === search.status ? previous : [...previous.slice(-5), search.status],
    )
  }, [search.status])
  return (
    <div className="framework-demo">
      <Field>
        <FieldLabel>Search the current publication</FieldLabel>
        <Input
          value={search.text}
          onValueChange={(value) => {
            void search.query(value)
          }}
        />
      </Field>
      <div className="framework-actions">
        <Button
          onClick={() => {
            void search.retry()
          }}
        >
          Retry
        </Button>
        <Button
          onClick={() => {
            void search.query("")
          }}
        >
          Clear
        </Button>
        <Button
          disabled={!search.results[0]}
          onClick={() => {
            const hit = search.results[0]
            if (hit) search.select(hit)
          }}
        >
          Select first result
        </Button>
      </div>
      <output aria-label="Search event trace">{trace.join(" → ")}</output>
      <dl>
        <dt>Results</dt>
        <dd>{search.results.length}</dd>
        <dt>Selected route</dt>
        <dd>{selected || "None"}</dd>
        <dt>History</dt>
        <dd>{search.history.join(", ") || "None"}</dd>
      </dl>
    </div>
  )
}

export function DocumentExample({ docsContext }: PreviewContextProps = {}) {
  const [runtime, setRuntime] = useState<Awaited<ReturnType<typeof openRuntime>>>()
  const [error, setError] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    void openRuntime(controller.signal).then(
      (value) => {
        if (!controller.signal.aborted) setRuntime(value)
      },
      () => {
        if (!controller.signal.aborted) setError(true)
      },
    )
    return () => controller.abort()
  }, [])
  const identity = useMemo(
    () => ({
      scope: "framework",
      id: "content-primitives",
      dimensions: exampleContext(docsContext),
    }),
    [docsContext],
  )
  return (
    <div className="framework-demo">
      {runtime ? (
        <DocsProvider runtime={runtime}>
          <Document.Root identity={identity} anchorPrefix="framework-demo">
            <Document.Title level={3} />
            <Document.Description />
            <Document.Content
              section="body"
              loading={<p>Reading the published guide…</p>}
              render={(markdown) => (
                <p>{markdown.split("\n\n").find((part) => part.trim() && !part.startsWith("#"))}</p>
              )}
            />
            <Document.Outline />
          </Document.Root>
        </DocsProvider>
      ) : (
        <p role="status">{error ? "Publication unavailable." : "Loading publication…"}</p>
      )}
    </div>
  )
}
