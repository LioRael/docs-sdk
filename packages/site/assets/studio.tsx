import { createMemo, createSignal, For, onCleanup, Show, untrack } from "solid-js"
import { render } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import { Input } from "@ui-sdk/solid/input"
import type { AutopilotReview, AutopilotSummary } from "@docs-sdk-dev/node/internal/authoring"
import { request, type Page } from "./workbench-editor.tsx"
import {
  call,
  Choice,
  Confirm,
  Icon,
  titles,
  type Settings,
  type View,
} from "./studio-controls.tsx"
import { Changes, Checks, Findings, RunDialog, Runs, time } from "./studio-review.tsx"
import { Pages } from "./studio-pages.tsx"
import { Preview } from "./studio-preview.tsx"

const sections: { label: string; views: View[] }[] = [
  { label: "Workspace", views: ["overview", "pages", "preview"] },
  { label: "Autopilot", views: ["inbox", "changes", "runs"] },
  { label: "Quality", views: ["coverage", "examples", "translations", "insights"] },
  { label: "Project", views: ["knowledge", "settings"] },
]
const views = sections.flatMap((section) => section.views)
const fromHash = () => views.find((id) => id === location.hash.slice(1)) ?? "overview"
type History = { runs: AutopilotSummary[]; total: number }

function Studio() {
  const [view, setView] = createSignal<View>(fromHash())
  const [settings, setSettings] = createSignal<Settings>()
  const [pages, setPages] = createSignal<Page[]>([])
  const [selected, select] = createSignal<Page>()
  const [history, setHistory] = createSignal<History>({ runs: [], total: 0 })
  const [run, setRun] = createSignal<AutopilotReview>()
  const [progress, setProgress] = createSignal("")
  const [notice, setNotice] = createSignal("")
  const [error, setError] = createSignal("")
  const [query, setQuery] = createSignal("")
  const [filter, setFilter] = createSignal("all")
  const [limit, setLimit] = createSignal(50)
  const busy = () => !!progress()
  const languages = createMemo(
    () => new Set(pages().flatMap((item) => item.identity.dimensions.locale ?? [])),
  )
  const filtered = createMemo(() =>
    pages().filter((page) => {
      const category = page.file ? "local" : "generated"
      const term = query().toLowerCase().trim()
      return (
        (filter() === "all" || filter() === category) &&
        (!term ||
          [page.title, page.file, page.route, page.key].join(" ").toLowerCase().includes(term))
      )
    }),
  )
  const issues = createMemo(() => run()?.findings.filter((item) => item.severity !== "info").length)
  const badge = (id: View) =>
    id === "inbox" ? issues() : id === "changes" ? run()?.files.length : undefined
  const draft = { guard: undefined as (() => boolean) | undefined }
  function guard(check?: () => boolean) {
    draft.guard = check
  }
  function canLeave() {
    if (!draft.guard || draft.guard()) return true
    setError("Save or discard your open edits before leaving this view.")
    return false
  }
  function navigate(next: View, page?: Page) {
    if (untrack(view) !== next && !canLeave()) return
    if (page) select(page)
    setView(next)
    setError("")
    setNotice("")
    window.history.replaceState(null, "", "#" + next)
    document.querySelector("main")?.scrollTo(0, 0)
    document.title = titles[next] + " · Docs Studio"
  }
  function protect(event: BeforeUnloadEvent) {
    if (draft.guard && !draft.guard()) event.preventDefault()
  }
  window.addEventListener("beforeunload", protect)
  onCleanup(() => window.removeEventListener("beforeunload", protect))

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

  async function refresh(file?: string) {
    try {
      const [project, items] = await Promise.all([
        call<Settings>("settings"),
        request<Page[]>("pages", {}),
      ])
      setSettings(project)
      setPages(items)
      const current = untrack(selected)
      const next = items.find((item) => (file ? item.file === file : item.key === current?.key))
      if (next || current || file) select(next ?? items[0])
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error))
    }
  }
  async function recent() {
    const result = await call<History>("history", { limit: 100 })
    setHistory(result)
    return result.runs[0]
  }
  function load() {
    void perform("Opening the project…", async () => {
      await refresh()
      const row = await recent()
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
        navigate(review.files.length ? "changes" : "inbox")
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
      navigate(item.files.length ? "changes" : "inbox")
    })
  }
  function write(action: "apply" | "revert") {
    const review = run()?.review
    void perform(action === "apply" ? "Saving files…" : "Restoring files…", async () => {
      await call(action, { review })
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
  function edit(page: Page, line?: number) {
    navigate("pages", { ...page, line })
  }
  const NavItem = (props: { id: View }) => (
    <Button
      class="nav-item"
      aria-current={props.id === view() ? "page" : undefined}
      disabled={busy()}
      onClick={() => navigate(props.id)}
    >
      <Icon name={props.id} />
      {titles[props.id]}
      <Show when={!!badge(props.id)}>
        <span>{badge(props.id)}</span>
      </Show>
    </Button>
  )
  const Overview = () => (
    <>
      <div class="row">
        <h1>Overview</h1>
        <Button disabled={busy()} onClick={() => start({})}>
          <Icon name="check" />
          Check now
        </Button>
      </div>
      <div class="metrics">
        <For
          each={[
            { label: "Pages", amount: pages().length, id: "pages" as const },
            { label: "Languages", amount: languages().size || "—", id: "translations" as const },
            { label: "Errors and warnings", amount: issues() ?? "—", id: "inbox" as const },
            { label: "Changed files", amount: run()?.files.length ?? "—", id: "changes" as const },
          ]}
        >
          {(item) => (
            <Button
              class="metric"
              aria-label={"Browse " + item.label.toLowerCase() + " · " + item.amount}
              disabled={busy()}
              onClick={() => navigate(item.id)}
            >
              <span>
                {item.label}
                <Icon name="arrow" />
              </span>
              <strong>{item.amount}</strong>
            </Button>
          )}
        </For>
      </div>
      <Show
        when={run()}
        fallback={
          <div class="welcome">
            <Icon name="check" />
            <div>
              <h2>Run your first review</h2>
              <p>
                Check links, content contracts and translations across this project. You can inspect
                every proposed edit before saving it.
              </p>
            </div>
          </div>
        }
      >
        {(current) => (
          <section class="stack">
            <div class="row">
              <h2>Selected review</h2>
              <small>
                {time(current().at)} · {current().review.slice(0, 10)}
              </small>
            </div>
            <Checks run={current()} />
          </section>
        )}
      </Show>
      <section class="stack">
        <div class="row">
          <h2>Recent runs</h2>
          <Button disabled={busy()} onClick={() => navigate("runs")}>
            View runs <Icon name="arrow" />
          </Button>
        </div>
        <Runs items={history().runs.slice(0, 4)} busy={busy()} open={open} />
      </section>
      <section class="stack">
        <h2>Workspace</h2>
        <div class="item-list">
          <For each={pages().slice(0, 4)}>
            {(page) => (
              <div class="item">
                <div>
                  <strong>{page.title}</strong>
                  <small>{page.file ?? page.origin?.source ?? page.key}</small>
                </div>
                <Button onClick={() => edit(page)}>Open page</Button>
              </div>
            )}
          </For>
        </div>
      </section>
    </>
  )

  return (
    <div class="shell">
      <aside>
        <div class="brand">
          <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
            <rect width="28" height="28" rx="7" fill="currentColor" />
            <path d="M6 6h9l6 6v10H6z" fill="var(--paper)" />
            <path d="M15 6v7h6" stroke="currentColor" stroke-width="2" />
            <path d="M9 16h9M9 19h6" stroke="currentColor" stroke-width="1.5" />
          </svg>
          Docs Studio
        </div>
        <nav aria-label="Studio">
          <For each={sections}>
            {(group) => (
              <div>
                <div class="group-label">{group.label}</div>
                <For each={group.views}>{(id) => <NavItem id={id} />}</For>
              </div>
            )}
          </For>
        </nav>
        <small class="local">
          <span />
          Local workspace
        </small>
      </aside>
      <main>
        <header>
          <div class="project">
            <Icon name="knowledge" />
            <strong>{settings()?.project ?? "Project"}</strong>
            <span>/</span>
            {titles[view()]}
          </div>
          <div class="mobile">
            <Choice
              label="Studio view"
              hiddenLabel
              value={view()}
              items={views.map((value) => ({ value, label: titles[value] }))}
              change={(value) => {
                const next = views.find((view) => view === value)
                if (next) navigate(next)
              }}
            />
          </div>
          <Show when={settings()}>
            {(project) => (
              <div class="actions">
                <a
                  class="text-link site-link"
                  href={project().basePath + "/"}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open site
                  <Icon name="launch" />
                </a>
                <Confirm
                  busy={busy()}
                  trigger="Build site"
                  confirm="Build locally"
                  title="Build the local site?"
                  description="Compile the saved files and replace the local publication in dist/site. No deployment will run."
                  action={build}
                />
                <Show when={view() !== "preview" && view() !== "pages"}>
                  <RunDialog settings={project()} start={start} busy={busy()} />
                </Show>
              </div>
            )}
          </Show>
        </header>
        <div class="content" data-view={view()}>
          <div role="status" aria-live="polite">
            <Show when={progress() || notice()}>
              <div class="notice">
                <span>{progress() || notice()}</span>
                <Show when={cancellable()}>
                  <Button onClick={() => controller?.abort()}>Stop review</Button>
                </Show>
              </div>
            </Show>
          </div>
          <Show when={error()}>
            <div role="alert" class="notice">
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
              <div class="stack">
                <Show when={view() === "overview"}>
                  <Overview />
                </Show>
                <Show when={view() === "pages"}>
                  <Pages
                    pages={pages()}
                    page={selected()}
                    settings={project()}
                    select={select}
                    refresh={refresh}
                    guard={guard}
                    preview={() => navigate("preview")}
                  />
                </Show>
                <Show when={view() === "preview"}>
                  <Preview
                    pages={pages()}
                    selected={selected()}
                    settings={project()}
                    select={select}
                    guard={guard}
                  />
                </Show>
                <Show when={view() === "runs"}>
                  <div class="row">
                    <h1>Runs</h1>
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
                  <small>
                    Showing {history().runs.length} of {history().total} local reviews
                  </small>
                  <Runs items={history().runs} active={run()?.review} busy={busy()} open={open} />
                </Show>
                <Show when={view() === "settings"}>
                  <h1>Settings</h1>
                  <section class="panel stack">
                    <div class="row">
                      <h2>Autopilot</h2>
                      <Show
                        when={!project().configured}
                        fallback={<code>docs.autopilot.json</code>}
                      >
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
                </Show>
                <Show when={view() === "knowledge"}>
                  <div class="row">
                    <h1>Knowledge</h1>
                    <small>{filtered().length} pages</small>
                  </div>
                  <div class="row">
                    <Input
                      type="search"
                      aria-label="Find sources"
                      placeholder="Search titles, routes or sources"
                      value={query()}
                      onValueChange={setQuery}
                    />
                    <Choice
                      hiddenLabel
                      label="Source type"
                      value={filter()}
                      change={setFilter}
                      items={[
                        { value: "all", label: "All pages" },
                        { value: "local", label: "Authored" },
                        { value: "generated", label: "Generated" },
                      ]}
                    />
                  </div>
                  <div class="item-list">
                    <For
                      each={filtered().slice(0, limit())}
                      fallback={<p class="empty">No matching pages.</p>}
                    >
                      {(page) => (
                        <div class="item">
                          <div>
                            <strong>{page.title}</strong>
                            <small>
                              {page.file ?? page.origin?.source ?? page.template?.id ?? "Generated"}{" "}
                              · {page.route}
                            </small>
                          </div>
                          <div class="actions">
                            <a
                              class="text-link"
                              href={"/__docs/inspect?route=" + encodeURIComponent(page.route)}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Evidence
                              <Icon name="launch" />
                            </a>
                            <Button onClick={() => edit(page)}>Open page</Button>
                          </div>
                        </div>
                      )}
                    </For>
                  </div>
                  <Show when={filtered().length > limit()}>
                    <Button onClick={() => setLimit((n) => n + 50)}>More pages</Button>
                  </Show>
                </Show>
                <Show
                  when={[
                    "inbox",
                    "changes",
                    "examples",
                    "insights",
                    "coverage",
                    "translations",
                  ].includes(view())}
                >
                  <div class="row">
                    <h1>{titles[view()]}</h1>
                    <Show when={run()}>
                      {(current) => (
                        <small>
                          {time(current().at)} · {current().review.slice(0, 10)}
                        </small>
                      )}
                    </Show>
                  </div>
                  <Show
                    when={run()}
                    fallback={<p class="empty">Start a new run to review this project.</p>}
                  >
                    {(current) => (
                      <>
                        <div class="row">
                          <div class="inline">
                            <span
                              class="status"
                              data-status={
                                current().state === "planned" ? current().status : current().state
                              }
                            >
                              {current().state === "planned" ? current().status : current().state}
                            </span>
                            <strong>{current().request || "Documentation review"}</strong>
                          </div>
                          <Show when={view() === "changes" || current().files.length > 0}>
                            <Button
                              onClick={() => navigate(view() === "changes" ? "inbox" : "changes")}
                            >
                              {view() === "changes" ? "View findings" : "Review changes"}
                              <Icon name="arrow" />
                            </Button>
                          </Show>
                        </div>
                        <Show
                          when={view() === "changes"}
                          fallback={
                            <Findings view={view()} run={current()} pages={pages()} edit={edit} />
                          }
                        >
                          <Changes run={current()} busy={busy()} act={write} />
                        </Show>
                      </>
                    )}
                  </Show>
                </Show>
              </div>
            )}
          </Show>
        </div>
      </main>
    </div>
  )
}

render(() => <Studio />, document.getElementById("studio")!)
