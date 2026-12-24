import { createMemo, createSignal, onCleanup, Show, untrack } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/solid/tabs"
import type { AutopilotReview, AutopilotSummary } from "@docs-sdk-dev/node/internal/authoring"
import { mountDevToolbar, type StudioPanel } from "./dev-toolbar.tsx"
import { request, Workbench, type Page } from "./workbench-editor.tsx"
import {
  call,
  Choice,
  Confirm,
  download,
  titles,
  type Settings,
  type View,
} from "./studio-controls.tsx"
import { Changes, Checks, Findings, RunDialog, Runs, time } from "./studio-review.tsx"
import { Pages } from "./studio-pages.tsx"

type History = { runs: AutopilotSummary[]; total: number }
type Tab = "page" | "review" | "history" | "project"
const reportViews: View[] = ["inbox", "changes", "coverage", "examples", "translations", "insights"]

// Keep the user's place while the panel is closed without taking over page URLs or anchors.
let lastTab: Tab = "page"
let lastView: View = "inbox"
let lastReview: string | undefined

function reveal(line?: number) {
  if (!line || !Number.isSafeInteger(line) || line < 1) return
  requestAnimationFrame(() => {
    const targets = document.querySelectorAll<HTMLElement>(
      `#main [data-docs-editor-source$=":${line}"]`,
    )
    const target = targets.length === 1 ? targets[0] : undefined
    if (!target) return
    target.scrollIntoView({ block: "center", behavior: "instant" })
    if (!target.isContentEditable) return
    target.closest<HTMLElement>('[contenteditable="true"]')?.focus({ preventScroll: true })
    const range = document.createRange()
    range.selectNodeContents(target)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
  })
}

const Studio: StudioPanel = (props) => {
  const [tab, setTab] = createSignal<Tab>(lastTab)
  const [view, setView] = createSignal<View>(lastView)
  const [settings, setSettings] = createSignal<Settings>()
  const [pages, setPages] = createSignal<Page[]>([])
  const current = createMemo(() => pages().find((page) => page.route === location.pathname))
  const [source, setSource] = createSignal<Page>()
  const [history, setHistory] = createSignal<History>({ runs: [], total: 0 })
  const [run, setRun] = createSignal<AutopilotReview>()
  const [progress, setProgress] = createSignal("")
  const [notice, setNotice] = createSignal("")
  const [error, setError] = createSignal("")
  const busy = () => !!progress()
  const issues = createMemo(() => run()?.findings.filter((item) => item.severity !== "info").length)
  let checkDraft: (() => boolean) | undefined
  let reserved = false
  let stale = false
  let navigating = false
  const guard = (check: () => boolean) => {
    checkDraft = check
    return () => {
      if (checkDraft === check) checkDraft = undefined
    }
  }
  function canLeave() {
    if (busy()) return false
    if (!checkDraft || checkDraft()) return true
    setError("Save or discard your changes before leaving this view.")
    return false
  }
  function protect(event: Event) {
    if (navigating) return
    if (canLeave()) {
      if (event.type === "docs:before-page-change") {
        navigating = true
        props.close()
      }
      return
    }
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  // The native editor keeps its revision pinned until it closes. Never let a second
  // writer replace an open draft. Reload once when the reviewed edits are finished.
  function writable() {
    if (reserved) return true
    if (!window.dispatchEvent(new Event("docs:before-layout-write", { cancelable: true }))) {
      setError("Save or discard your changes on the page first.")
      return false
    }
    return true
  }
  function reserve() {
    if (!writable()) return false
    if (!reserved) {
      reserved = true
      window.dispatchEvent(new CustomEvent("docs:layout-writing", { detail: true }))
    }
    return true
  }
  function release() {
    if (!reserved || (stale && !navigating)) return
    reserved = false
    window.dispatchEvent(new CustomEvent("docs:layout-writing", { detail: false }))
  }
  untrack(() => props.guard(canLeave))
  window.addEventListener("beforeunload", protect)
  window.addEventListener("docs:before-page-change", protect, true)
  onCleanup(() => {
    props.guard()
    lastTab = tab()
    lastView = view()
    lastReview = run()?.review
    window.removeEventListener("beforeunload", protect)
    window.removeEventListener("docs:before-page-change", protect, true)
    controller?.abort()
    if (stale && !navigating) props.refresh()
    else release()
  })
  function navigate(next: Tab) {
    setSource(undefined)
    release()
    setTab(next)
    setError("")
    setNotice("")
  }
  function report(next: View) {
    setView(next)
    navigate("review")
  }
  function openSource(page: Page, line?: number) {
    if (!canLeave() || !reserve()) return
    setTab("page")
    setNotice("")
    setError("")
    setSource({ ...page, line })
  }
  function go(page: Page, line?: number) {
    const target = new URL(page.route, location.href)
    if (target.origin !== location.origin) throw new Error("Choose a local page.")
    if (settings()?.editor && (props.editing || page.file?.match(/\.mdx?$/))) {
      target.searchParams.set("__docs_edit", "1")
      if (line) target.searchParams.set("__docs_line", String(line))
    }
    navigating = true
    location.assign(target.href)
  }
  function edit(page: Page, line?: number) {
    if (!canLeave() || !writable()) return
    if (page.route !== location.pathname || stale) return go(page, line)
    props.close()
    if (settings()?.editor && page.file?.match(/\.mdx?$/) && !props.editing)
      void props.edit().then(() => reveal(line))
    else reveal(line)
  }

  let controller: AbortController | undefined
  const [cancellable, setCancellable] = createSignal(false)
  async function perform(message: string, action: () => Promise<void>) {
    if (untrack(busy)) return
    setProgress(message)
    setError("")
    setNotice("")
    try {
      await action()
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error))
    } finally {
      setProgress("")
    }
  }

  async function refresh() {
    const [project, items] = await Promise.all([
      call<Settings>("settings"),
      request<Page[]>("pages", {}),
    ])
    setSettings(project)
    setPages(items)
    return items
  }
  async function changed(file?: string) {
    const items = await refresh()
    const next = (file ? items.find((page) => page.file === file) : undefined) ?? items[0]
    if (next) go(next)
    else {
      navigating = true
      location.assign("/__docs/studio")
    }
  }
  async function recent() {
    const result = await call<History>("history", { limit: 100 })
    setHistory(result)
    return result.runs.find((row) => row.review === lastReview) ?? result.runs[0]
  }
  function load() {
    void perform("Opening the project…", async () => {
      const [, row] = await Promise.all([refresh(), recent()])
      if (row) setRun(await call<AutopilotReview>("show", { review: row.review }))
    })
  }
  load()
  function start(params: unknown) {
    if (!canLeave()) return
    void perform("Checking documentation…", async () => {
      controller = new AbortController()
      setCancellable(true)
      try {
        const review = await call<AutopilotReview>("run", params, controller.signal)
        setRun(review)
        await recent()
        report(review.files.length ? "changes" : "inbox")
        if (review.status === "fail")
          setError("A check failed. Review the findings before making another proposal.")
      } catch (error) {
        if (controller.signal.aborted) setNotice("Stopped the review.")
        else throw error
      } finally {
        controller = undefined
        setCancellable(false)
      }
    })
  }
  function open(review: string) {
    void perform("Loading the review…", async () => {
      const item = await call<AutopilotReview>("show", { review })
      setRun(item)
      report(item.files.length ? "changes" : "inbox")
    })
  }
  function write(action: "apply" | "revert") {
    if (busy() || !reserve()) return
    const review = run()?.review
    void perform(action === "apply" ? "Saving files…" : "Restoring files…", async () => {
      try {
        await call(action, { review })
        stale = true
      } finally {
        release()
      }
      setRun(await call<AutopilotReview>("show", { review }))
      await Promise.all([recent(), refresh()])
      setNotice(action === "apply" ? "Saved reviewed files." : "Restored original files.")
    })
  }
  function build() {
    if (!canLeave()) return
    void perform("Building the local publication…", async () => {
      const result = await call<{ directory: string; documents: number; buildRevision: string }>(
        "build",
      )
      setNotice(
        "Built " +
          result.documents +
          " documents in " +
          result.directory +
          " · " +
          result.buildRevision.slice(0, 12),
      )
    })
  }

  return (
    <Tabs
      class="docs-dev-config-tabs docs-studio"
      value={tab()}
      activation="manual"
      onValueChange={(next, details) => {
        if (
          !canLeave() ||
          (next !== "page" && next !== "review" && next !== "history" && next !== "project")
        )
          details.cancel()
        else navigate(next)
      }}
    >
      <TabsList class="docs-dev-tabs" aria-label="Studio tools">
        <TabsTab value="page">Page</TabsTab>
        <TabsTab value="review">Review{issues() ? " · " + issues() : ""}</TabsTab>
        <TabsTab value="history">History</TabsTab>
        <TabsTab value="project">Project</TabsTab>
      </TabsList>
      <div role="status" aria-live="polite">
        <Show when={progress() || notice()}>
          <div class="docs-studio-notice">
            <span>{progress() || notice()}</span>
            <Show when={cancellable()}>
              <Button onClick={() => controller?.abort()}>Stop review</Button>
            </Show>
          </div>
        </Show>
      </div>
      <Show when={error()}>
        <div role="alert" class="docs-studio-notice">
          <span>{error()}</span>
          <Button onClick={() => setError("")}>Dismiss</Button>
        </div>
      </Show>
      <Show
        when={settings()}
        fallback={
          <Show when={!busy()}>
            <Button onClick={load}>Retry</Button>
          </Show>
        }
      >
        {(project) => (
          <>
            <TabsPanel value="page" class="docs-dev-editor">
              <div class="docs-studio-stack">
                <Show
                  when={source()}
                  fallback={
                    <Pages
                      pages={pages()}
                      page={current()}
                      settings={project()}
                      editing={props.editing}
                      source={openSource}
                      edit={edit}
                      guard={guard}
                      reserve={reserve}
                      release={release}
                      refresh={changed}
                    />
                  }
                >
                  {(selected) => (
                    <>
                      <div class="docs-studio-row">
                        <Button
                          onClick={() => {
                            if (canLeave()) navigate("page")
                          }}
                        >
                          Back to page
                        </Button>
                        <strong>{selected().title}</strong>
                      </div>
                      <Workbench
                        studio={{
                          initial: selected(),
                          guard,
                          download,
                          saved: () => {
                            stale = true
                          },
                        }}
                      />
                    </>
                  )}
                </Show>
              </div>
            </TabsPanel>
            <TabsPanel value="review" class="docs-dev-editor">
              <div class="docs-studio-stack">
                <div class="docs-studio-row">
                  <Choice
                    label="Review section"
                    hiddenLabel
                    value={view()}
                    items={reportViews.map((value) => ({ value, label: titles[value] }))}
                    change={(value) => {
                      const next = reportViews.find((id) => id === value)
                      if (next) setView(next)
                    }}
                  />
                  <div class="docs-studio-actions">
                    <Button disabled={busy()} onClick={() => start({})}>
                      Check now
                    </Button>
                    <RunDialog settings={project()} start={start} busy={busy()} />
                  </div>
                </div>
                <Show
                  when={run()}
                  fallback={<p>Run a check to see findings and proposed edits.</p>}
                >
                  {(current) => (
                    <>
                      <div class="docs-studio-row">
                        <div>
                          <strong>{current().request || "Documentation review"}</strong>
                          <small>
                            {time(current().at)} · {current().review.slice(0, 10)}
                          </small>
                        </div>
                        <Show when={view() === "changes" || current().files.length > 0}>
                          <Button
                            onClick={() => setView(view() === "changes" ? "inbox" : "changes")}
                          >
                            {view() === "changes" ? "View findings" : "Review changes"}
                          </Button>
                        </Show>
                      </div>
                      <Show
                        when={view() === "changes"}
                        fallback={
                          <>
                            <details>
                              <summary>Checks · {current().status}</summary>
                              <Checks run={current()} />
                            </details>
                            <Findings
                              view={view()}
                              run={current()}
                              pages={pages()}
                              edit={edit}
                              source={openSource}
                            />
                          </>
                        }
                      >
                        <Changes run={current()} busy={busy()} act={write} />
                      </Show>
                    </>
                  )}
                </Show>
              </div>
            </TabsPanel>
            <TabsPanel value="history" class="docs-dev-editor">
              <div class="docs-studio-stack">
                <div class="docs-studio-row">
                  <small>
                    Showing {history().runs.length} of {history().total} local reviews
                  </small>
                  <Button
                    disabled={busy()}
                    onClick={() =>
                      void perform("Refreshing runs…", async () => {
                        await recent()
                      })
                    }
                  >
                    Refresh runs
                  </Button>
                </div>
                <Runs items={history().runs} active={run()?.review} busy={busy()} open={open} />
              </div>
            </TabsPanel>
            <TabsPanel value="project" class="docs-dev-editor">
              <div class="docs-studio-stack">
                <div class="docs-studio-row">
                  <strong>{project().project}</strong>
                  <Confirm
                    busy={busy()}
                    trigger="Build site"
                    confirm="Build locally"
                    title="Build the local site?"
                    description="Compile the saved files and replace the local publication in dist/site. No deployment will run."
                    action={build}
                  />
                </div>
                <section class="docs-studio-panel docs-studio-stack">
                  <div class="docs-studio-row">
                    <h2>Autopilot</h2>
                    <Show when={!project().configured} fallback={<code>docs.autopilot.json</code>}>
                      <Button
                        disabled={busy()}
                        data-agent-confirm="Creates docs.autopilot.json"
                        onClick={() =>
                          void perform("Saving defaults…", async () => {
                            await call("init")
                            await refresh()
                          })
                        }
                      >
                        Save default settings
                      </Button>
                    </Show>
                  </div>
                  <dl>
                    <dt>Mode</dt>
                    <dd>{project().mode}</dd>
                    <dt>Include</dt>
                    <dd>{project().include.join(", ")}</dd>
                    <dt>Ignore</dt>
                    <dd>{project().ignore.join(", ") || "No additional exclusions"}</dd>
                    <dt>External code</dt>
                    <dd>{project().repositories.join(", ") || "None"}</dd>
                    <dt>Agent</dt>
                    <dd>
                      {project().provider ?? "Unconfigured"} ·{" "}
                      {project().permissions.agent ? "Available" : "Off"}
                    </dd>
                    <dt>Project checks</dt>
                    <dd>
                      {project().checks} configured ·{" "}
                      {project().permissions.checks ? "Available" : "Off"}
                    </dd>
                    <dt>Inline editor</dt>
                    <dd>{project().editor ? "Installed" : "Not installed"}</dd>
                    <dt>Preview build</dt>
                    <dd>
                      <code>{project().buildRevision}</code>
                    </dd>
                  </dl>
                  <p>
                    Review the configuration file before enabling an agent or project commands.
                    Restart with <code>docs studio --agent</code> or{" "}
                    <code>docs studio --allow-execute</code> to make those options available for a
                    run.
                  </p>
                </section>
              </div>
            </TabsPanel>
          </>
        )}
      </Show>
    </Tabs>
  )
}

if (window === window.top) {
  const location = new URL(window.location.href)
  const enterEditMode = location.searchParams.get("__docs_edit") === "1"
  const line = Number(location.searchParams.get("__docs_line"))
  if (enterEditMode) {
    location.searchParams.delete("__docs_edit")
    location.searchParams.delete("__docs_line")
    window.history.replaceState(window.history.state, "", location.href)
  }
  mountDevToolbar({ panel: Studio, enterEditMode, ready: () => reveal(line) })
}
