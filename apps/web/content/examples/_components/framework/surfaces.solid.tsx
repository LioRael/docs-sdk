import { createEffect, createMemo, createSignal, onCleanup, Show } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { Field, FieldLabel } from "@ui-sdk/solid/field"
import { Input } from "@ui-sdk/solid/input"
import { DocsProvider, type DocsRuntime } from "@docs-sdk-dev/solid"
import { createDocumentNavigationActions } from "@docs-sdk-dev/web/agent"
import { createAppearance } from "@docs-sdk-dev/web/appearance"
import { ThemeSwitcher } from "@docs-sdk-dev/solid/appearance"
import {
  ApiReference,
  Callout,
  Cards,
  FileList,
  Heading,
  Media,
  Reference,
  TypeTable,
  createApiRequestBehavior,
  createReferenceBehavior,
} from "@docs-sdk-dev/solid/content"
import {
  FileTree,
  MediaZoom,
  ReferencePreview,
  createFileTreeBehavior,
} from "@docs-sdk-dev/solid/content/interactive"
import { DimensionSelect } from "@docs-sdk-dev/solid/dimension-picker"
import { Document } from "@docs-sdk-dev/solid/document"
import {
  Breadcrumb,
  Navigation,
  Pagination,
  createNavigationBehavior,
} from "@docs-sdk-dev/solid/navigation"
import { InteractiveNavigationTree } from "@docs-sdk-dev/solid/navigation-tree"
import { Outline } from "@docs-sdk-dev/solid/outline"
import { Reading, createReadingPreferences } from "@docs-sdk-dev/solid/reading"
import { SectionSearch } from "@docs-sdk-dev/solid/search-ui"
import { createSearchStore } from "@docs-sdk-dev/solid/search"
import type { Appearance } from "@docs-sdk-dev/core/theme"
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
    <div class="framework-demo">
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
    <div class="framework-demo">
      <Heading.Root anchor="published-artifacts-demo" depth={3}>
        Published artifacts
      </Heading.Root>
      <Heading.Anchor anchor="published-artifacts-demo">Link to published artifacts</Heading.Anchor>
    </div>
  )
}

export function CardsExample() {
  return (
    <div class="framework-demo">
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
    <div class="framework-demo">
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
    <div class="framework-demo">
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
    <div class="framework-demo">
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

export function FileTreeExample() {
  const [file, setFile] = createSignal("None")
  const tree = createFileTreeBehavior()
  const items = [
    { value: "content", label: "content", children: [{ value: "guide", label: "guide.mdx" }] },
  ]
  return (
    <div class="framework-demo">
      <FileTree.Root
        aria-label="Example source files"
        items={items}
        controller={tree}
        onAction={(value) => {
          if (value === "guide") setFile("guide.mdx")
        }}
      />
      <Button onClick={() => tree.reveal("guide")}>Reveal guide.mdx</Button>
      <output>Opened file {file()}</output>
    </div>
  )
}

export function MediaZoomExample() {
  return (
    <div class="framework-demo">
      <MediaZoom.Root>
        <MediaZoom.Trigger>Enlarge app icon</MediaZoom.Trigger>
        <MediaZoom.Preview class="framework-overlay">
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
    <div class="framework-demo">
      <Reference.Link href={codeBlock}>Compose a Code Block</Reference.Link>
    </div>
  )
}

export function ReferencePreviewExample({ docsContext }: PreviewContextProps = {}) {
  const [excerpt, setExcerpt] = createSignal("Open the preview to read a section excerpt.")
  let pending: AbortController | undefined
  onCleanup(() => pending?.abort())
  async function load(open: boolean) {
    pending?.abort()
    pending = undefined
    if (!open) return
    const controller = new AbortController()
    pending = controller
    const { signal } = controller
    setExcerpt("Loading excerpt…")
    try {
      const runtime = await openRuntime(signal)
      const target = {
        scope: "framework/components/code",
        id: "code-block",
        dimensions: exampleDimensions(),
      }
      const resolved = await createReferenceBehavior(runtime).resolve(
        target,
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
    <div class="framework-demo">
      <ReferencePreview.Root onOpenChange={load}>
        <ReferencePreview.Trigger>Preview Code Block</ReferencePreview.Trigger>
        <ReferencePreview.Content class="framework-overlay">
          <p>{excerpt()}</p>
          <ReferencePreview.Close>Close preview</ReferencePreview.Close>
        </ReferencePreview.Content>
      </ReferencePreview.Root>
      <Reference.Link href={codeBlock}>Open Code Block</Reference.Link>
    </div>
  )
}

export function ApiReferenceExample() {
  return (
    <div class="framework-demo">
      <ApiReference.Endpoint aria-label="Read the manifest">
        <Heading.Root depth={3} anchor="api-example-endpoint">
          GET /manifest.json
        </Heading.Root>
        <ApiReference.Parameter>
          <FieldLabel>Accept</FieldLabel>
          <ApiReference.Control value="application/json" readonly />
        </ApiReference.Parameter>
      </ApiReference.Endpoint>
    </div>
  )
}

export function ApiRequestExample() {
  const request = createApiRequestBehavior(
    {
      method: "GET",
      server: globalThis.location?.origin ?? "",
      path: "/manifest.json",
      parameters: [],
      text: requestText,
    },
    {
      fetch: (input, init) => {
        if (new URL(String(input)).pathname !== "/manifest.json")
          throw new Error("Unexpected request path")
        return fetch(input, init)
      },
    },
  )
  return (
    <div class="framework-demo">
      <ApiReference.Request
        onSubmit={(event) => {
          event.preventDefault()
          void request.send()
        }}
      >
        <Button type="submit" disabled={request.pending()}>
          Read manifest
        </Button>
      </ApiReference.Request>
      <ApiReference.Response aria-live="polite">
        {request.status() || "GET /manifest.json"}
      </ApiReference.Response>
      <Show when={request.result()}>{(result) => <pre>{result().body.slice(0, 600)}</pre>}</Show>
    </div>
  )
}

export function NavigationTreeExample() {
  return (
    <div class="framework-demo framework-navigation-tree">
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
    <div class="framework-demo">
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
    <div class="framework-demo">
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

export function DimensionPickerExample() {
  const [selected, setSelected] = createSignal("solid")
  const choices = createMemo(() => [
    { value: "solid", label: "Solid", available: true, current: selected() === "solid" },
    { value: "react", label: "React", available: true, current: selected() === "react" },
  ])
  return (
    <div class="framework-demo">
      <DimensionSelect label="Example framework" choices={choices()} select={setSelected} />
      <output>Framework {selected()}</output>
    </div>
  )
}

export function ReadingProgressExample() {
  const [viewport, setViewport] = createSignal<HTMLElement>()
  const [article, setArticle] = createSignal<HTMLElement>()
  return (
    <div class="framework-demo">
      <Reading.Progress
        label="Example reading progress"
        article={article()}
        viewport={viewport()}
      />
      <section
        aria-label="Example scroll area"
        tabindex={0}
        ref={setViewport}
        class="framework-scroll"
      >
        <article ref={setArticle}>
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

export function ReadingPreferenceExample() {
  const [context, setContext] = createSignal<Context>({ mode: "quick" })
  const subscriptions = new Set<() => void>()
  const behavior = createReadingPreferences(
    { mode: { values: ["quick", "detailed"] } },
    {
      read: context,
      change(name, value) {
        setContext((previous) => ({ ...previous, [name]: value }))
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
  return (
    <div class="framework-demo">
      <Reading.Mode behavior={behavior} label="Reading mode" />
      <output>
        {context().mode === "quick"
          ? "Publish a revision."
          : "Publish the verified manifest, documents, and search index as one revision."}
      </output>
    </div>
  )
}

export function AppearanceExample() {
  const preference = createAppearance()
  const [appearance, setAppearance] = createSignal<Appearance>("system")
  createEffect(
    () => preference,
    (current) => {
      setAppearance(current.get().value)
      return current.subscribe((state) => setAppearance(state.value))
    },
  )
  return (
    <div class="framework-demo">
      <ThemeSwitcher
        preference={preference}
        label="Example appearance"
        renderOption={(value) => value}
      />
      <output>Preference {appearance()}</output>
    </div>
  )
}

export function SearchExample({ docsContext }: PreviewContextProps = {}) {
  let runtime: Promise<DocsRuntime> | undefined
  const lifetime = new AbortController()
  onCleanup(() => lifetime.abort())
  async function search(query: string, signal: AbortSignal) {
    runtime ??= openRuntime(lifetime.signal).catch((error) => {
      runtime = undefined
      throw error
    })
    const opened = await runtime
    return opened.search(query, { signal, limit: 6, context: exampleContext(docsContext) })
  }
  return (
    <div class="framework-demo">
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
  let publication: Promise<DocsRuntime> | undefined
  const lifetime = new AbortController()
  const search = createSearchStore({
    async search(text, { signal }) {
      publication ??= openRuntime(lifetime.signal).catch((error) => {
        publication = undefined
        throw error
      })
      return (await publication).search(text, {
        signal,
        limit: 5,
        context: exampleContext(docsContext),
      })
    },
    historyLimit: 5,
    select: (hit) => {
      setSelected(hit.route)
    },
  })
  const [state, setState] = createSignal(search.snapshot())
  const [trace, setTrace] = createSignal<string[]>(["idle"])
  const [selected, setSelected] = createSignal("")
  const unsubscribe = search.subscribe(() => {
    const snapshot = search.snapshot()
    setState(snapshot)
    setTrace((previous) =>
      previous.at(-1) === snapshot.status ? previous : [...previous.slice(-5), snapshot.status],
    )
  })
  onCleanup(() => {
    lifetime.abort()
    unsubscribe()
    search.destroy()
  })
  return (
    <div class="framework-demo">
      <Field>
        <FieldLabel>Search the current publication</FieldLabel>
        <Input
          value={state().text}
          onValueChange={(value) => {
            void search.query(value)
          }}
        />
      </Field>
      <div class="framework-actions">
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
          disabled={!state().results[0]}
          onClick={() => {
            const hit = state().results[0]
            if (hit) search.select(hit)
          }}
        >
          Select first result
        </Button>
      </div>
      <output aria-label="Search event trace">{trace().join(" → ")}</output>
      <dl>
        <dt>Results</dt>
        <dd>{state().results.length}</dd>
        <dt>Selected route</dt>
        <dd>{selected() || "None"}</dd>
        <dt>History</dt>
        <dd>{state().history.join(", ") || "None"}</dd>
      </dl>
    </div>
  )
}

export function PreviewLabel(props: { label: string }) {
  return (
    <div class="framework-demo">
      <Reference.Link href={framework}>{props.label || "Read the framework guide"}</Reference.Link>
    </div>
  )
}

export function DocumentExample({ docsContext }: PreviewContextProps = {}) {
  const [runtime, setRuntime] = createSignal<DocsRuntime>()
  const [error, setError] = createSignal(false)
  const lifetime = new AbortController()
  onCleanup(() => lifetime.abort())
  createEffect(
    () => undefined,
    () => {
      void openRuntime(lifetime.signal).then(
        (value) => {
          if (!lifetime.signal.aborted) setRuntime(value)
        },
        () => {
          if (!lifetime.signal.aborted) setError(true)
        },
      )
    },
  )
  return (
    <div class="framework-demo">
      <Show
        when={runtime()}
        fallback={
          <p role="status">{error() ? "Publication unavailable." : "Loading publication…"}</p>
        }
      >
        {(value) => (
          <DocsProvider runtime={value()}>
            <Document.Root
              identity={{
                scope: "framework",
                id: "content-primitives",
                dimensions: exampleContext(docsContext),
              }}
              anchorPrefix="framework-demo"
            >
              <Document.Title level={3} />
              <Document.Description />
              <Document.Content
                section="body"
                loading={<p>Reading the published guide…</p>}
                render={(markdown) => (
                  <p>
                    {markdown.split("\n\n").find((part) => part.trim() && !part.startsWith("#"))}
                  </p>
                )}
              />
              <Document.Outline />
            </Document.Root>
          </DocsProvider>
        )}
      </Show>
    </div>
  )
}

export function AgentActionsExample() {
  const [target, setTarget] = createSignal("No action has run.")
  const actions = createDocumentNavigationActions(
    () => [{ href: codeBlock, label: "Code Block", kind: "document" }],
    (route) => setTarget("Resolved " + route),
  )
  const open = (route: string) => {
    const outcome = actions.open(route)
    if (!outcome.ok) setTarget("Denied " + route)
  }
  return (
    <div class="framework-demo">
      <div class="framework-actions">
        <Button onClick={() => open(codeBlock)}>Open allowed target</Button>
        <Button onClick={() => open(tabs)}>Open unlisted target</Button>
      </div>
      <output>{target()}</output>
    </div>
  )
}
