import { createMemo, createSignal, For, Show, onCleanup, untrack } from "solid-js"
import { Menu, MenuTrigger, MenuContent, MenuItem } from "@ui-sdk/solid/menu"
import { Input } from "@ui-sdk/solid/input"
import { Preview as DevicePreview } from "./studio-preview.tsx"
import { Button } from "@ui-sdk/solid/button"
import {
  call,
  Check,
  Choice,
  Confirm,
  FileDiff,
  Icon,
  TextField,
  type Settings,
} from "./studio-controls.tsx"
import { request, type Page } from "./workbench-editor.tsx"

type FileChange = { file: string; before: string | null; after: string | null }
type Preview = {
  review: string
  files: FileChange[]
  findings: { message: string; source: string }[]
  routes: { before?: string; after: string }[]
}

export function Pages(props: {
  pages: Page[]
  page?: Page
  settings: Settings
  edit(page: Page): void
  source(page: Page): void
  reserve(): boolean
  release(): void
  guard(check: () => boolean): () => void
  refresh(file?: string): Promise<void>
  editing: boolean
}) {
  type Action = "new" | "move" | "archive" | "archives"
  type Archived = { file: string; review: string }
  const [action, setAction] = createSignal<Action>()
  const [archives, setArchives] = createSignal<Archived[]>([])
  const [archive, setArchive] = createSignal<Archived & { source: string; removed: string[] }>()
  const [path, setPath] = createSignal("")
  const [title, setTitle] = createSignal("")
  const [format, setFormat] = createSignal("markdown")
  const [redirect, setRedirect] = createSignal(true)
  const [review, setReview] = createSignal<Preview>()
  const [error, setError] = createSignal("")
  const [busy, setBusy] = createSignal(false)
  const [query, setQuery] = createSignal("")
  const [filter, setFilter] = createSignal("all")
  const [limit, setLimit] = createSignal(30)
  const filtered = createMemo(() => {
    const term = query().toLowerCase().trim()
    return props.pages.filter(
      (page) =>
        (filter() === "all" || filter() === (page.file ? "local" : "generated")) &&
        (!term ||
          [page.title, page.file, page.route, page.key].join(" ").toLowerCase().includes(term)),
    )
  })
  function canLeave() {
    return !busy() && !(action() && (path() || title()))
  }
  const unregister = untrack(() => props.guard(canLeave))
  if (unregister) onCleanup(unregister)

  function change(next?: Action) {
    setTitle("")
    setPath("")
    setError("")
    setReview(undefined)
    setAction(next)
  }
  async function manageArchive(item?: Archived, restore = false) {
    if (busy()) return
    if (item && !props.reserve()) return
    setError("")
    setBusy(true)
    try {
      if (item) {
        await request(restore ? "archive-restore" : "archive-apply", {
          file: item.file,
          review: item.review,
        })
        await props.refresh(restore ? item.file : undefined)
        change()
      } else if (restore) {
        setArchives(await request<Archived[]>("archives", {}))
        change("archives")
      } else {
        setArchive(
          await request<Archived & { source: string; removed: string[] }>("archive-preview", {
            file: props.page?.file,
          }),
        )
        change("archive")
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error))
    } finally {
      if (item) props.release()
      setBusy(false)
    }
  }
  function set<T>(assign: (value: T) => void) {
    return (value: T) => {
      assign(value)
      setReview(undefined)
      setError("")
    }
  }
  function params() {
    if (action() === "new")
      return {
        path: path().trim(),
        format: format(),
        ...(title().trim() && { title: title().trim() }),
      }
    return {
      kind: "document",
      from: props.page!.route.slice(props.settings.basePath.length),
      to: path().trim(),
      redirect: redirect(),
    }
  }

  async function submit(apply: boolean) {
    if (busy() || (apply && !props.reserve())) return
    setBusy(true)
    setError("")
    try {
      if (apply) {
        const current = review()!
        await call(action() + "-apply", { ...params(), review: current.review })
        const next = current.files.find((file) => file.before === null)?.file
        await props.refresh(next)
        change()
      } else if (action() === "new") {
        const result = await call<{ file: string; source: string; route: string; review: string }>(
          "new-preview",
          params(),
        )
        setReview({
          review: result.review,
          files: [{ file: result.file, before: null, after: result.source }],
          routes: [{ after: result.route }],
          findings: [],
        })
      } else setReview(await call<Preview>("move-preview", params()))
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error))
    } finally {
      if (apply) props.release()
      setBusy(false)
    }
  }
  return (
    <>
      <div class="docs-studio-row">
        <Show
          when={action()}
          fallback={
            <>
              <div>
                <strong>{props.page?.title ?? "This page"}</strong>
                <small>{props.page?.file ?? props.page?.origin?.source ?? location.pathname}</small>
              </div>
              <Menu
                onAction={(value) => {
                  if (value === "move") change("move")
                  if (value === "archive") void manageArchive()
                  if (value === "archives") void manageArchive(undefined, true)
                }}
              >
                <MenuTrigger aria-label="Page actions">
                  <Icon name="more" />
                </MenuTrigger>
                <MenuContent class="docs-control-menu" align="end" sideOffset={4}>
                  <MenuItem value="move" disabled={!props.page?.file}>
                    Move page
                  </MenuItem>
                  <MenuItem value="archive" disabled={!props.page?.file}>
                    Archive page
                  </MenuItem>
                  <MenuItem value="archives">Archived pages</MenuItem>
                </MenuContent>
              </Menu>
            </>
          }
        >
          {(name) => (
            <strong>
              {
                {
                  new: "New page",
                  move: "Move page",
                  archive: "Archive page",
                  archives: "Archived pages",
                }[name()]
              }
            </strong>
          )}
        </Show>
      </div>
      <Show when={error()}>
        <p role="alert">{error()}</p>
      </Show>
      <Show
        when={action()}
        fallback={
          <>
            <div class="docs-studio-actions">
              <Button disabled={busy()} onClick={() => change("new")}>
                <Icon name="add" /> New page
              </Button>
              <Show when={props.page}>
                {(page) => (
                  <>
                    <Show
                      when={
                        props.settings.editor && !props.editing && page().file?.match(/\.mdx?$/)
                      }
                    >
                      <Button onClick={() => props.edit(page())}>Edit page</Button>
                    </Show>
                    <Button onClick={() => props.source(page())}>
                      {page().file ? "View source" : "Create source"}
                    </Button>
                  </>
                )}
              </Show>
              <DevicePreview route={location.pathname + location.search} />
            </div>
            <div class="docs-studio-row">
              <Input
                type="search"
                aria-label="Find a page"
                placeholder="Find a page or source"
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
            <Show when={query().trim() || filter() !== "all"}>
              <div class="docs-studio-item-list">
                <For
                  each={filtered().slice(0, limit())}
                  fallback={<p class="docs-studio-empty">No matching pages.</p>}
                >
                  {(page) => (
                    <div class="docs-studio-item">
                      <Button
                        class="docs-studio-page-row"
                        aria-current={props.page?.key === page.key ? "page" : undefined}
                        onClick={() => props.edit(page)}
                      >
                        <span>
                          {page.title}
                          <small>{page.route}</small>
                        </span>
                      </Button>
                      <a
                        href={"/__docs/inspect?route=" + encodeURIComponent(page.route)}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={"Evidence for " + page.title}
                      >
                        Evidence <Icon name="launch" />
                      </a>
                    </div>
                  )}
                </For>
                <Show when={filtered().length > limit()}>
                  <Button onClick={() => setLimit((n) => n + 30)}>More pages</Button>
                </Show>
              </div>
            </Show>
          </>
        }
      >
        <Show when={action() === "archive" || action() === "archives"}>
          <div class="docs-studio-actions">
            <Button disabled={busy()} onClick={() => change()}>
              Back to pages
            </Button>
          </div>
          <Show when={action() === "archive" && archive()}>
            {(item) => (
              <>
                <p>
                  These routes will disappear from the next build. Move the page instead if an old
                  link needs a redirect.
                </p>
                <For each={item().removed}>{(route) => <code>{route}</code>}</For>
                <FileDiff file={item().file} before={item().source} after={null} />
                <div class="docs-studio-actions">
                  <Confirm
                    title="Remove this page from the project?"
                    trigger="Archive reviewed page"
                    confirm="Remove source"
                    description="The source file will be removed. A local copy stays in .docs-sdk for restoration on this machine."
                    busy={busy()}
                    action={() => void manageArchive(item())}
                  />
                </div>
              </>
            )}
          </Show>
          <Show when={action() === "archives"}>
            <div class="docs-studio-item-list">
              <For each={archives()} fallback={<p class="docs-studio-empty">No local archives.</p>}>
                {(item) => (
                  <div class="docs-studio-item">
                    <div>
                      <strong>{item.file}</strong>
                      <small>{item.review.slice(0, 12)}</small>
                    </div>
                    <Confirm
                      title="Restore this page?"
                      trigger="Restore page"
                      confirm="Restore file"
                      description={
                        "Restore the original file at " + item.file + " and verify the project."
                      }
                      busy={busy()}
                      action={() => void manageArchive(item, true)}
                    />
                  </div>
                )}
              </For>
            </div>
          </Show>
        </Show>
        <Show when={action() === "new" || action() === "move"}>
          <fieldset class="docs-studio-panel docs-studio-stack" disabled={busy()}>
            <Show
              when={action() === "new"}
              fallback={
                <p>
                  Move <code>{props.page?.route}</code> and update local references.
                </p>
              }
            >
              <TextField
                label="Page title"
                value={title()}
                change={set(setTitle)}
                placeholder="Install the SDK"
              />
              <Choice
                label="File format"
                value={format()}
                change={set(setFormat)}
                items={[
                  { value: "markdown", label: "Markdown" },
                  { value: "mdx", label: "MDX" },
                  { value: "json", label: "JSON document" },
                ]}
              />
            </Show>
            <TextField
              label="Page path"
              value={path()}
              change={set(setPath)}
              placeholder="guide/install"
            />
            <Show when={action() === "move"}>
              <Check label="Redirect the old URL" checked={redirect()} change={set(setRedirect)} />
            </Show>
            <div class="docs-studio-actions">
              <Button disabled={busy()} onClick={() => change()}>
                Cancel
              </Button>
              <Button disabled={busy() || !path().trim()} onClick={() => void submit(false)}>
                Review files
              </Button>
            </div>
          </fieldset>
          <Show when={review()}>
            {(plan) => (
              <div class="docs-studio-stack">
                <For each={plan().routes}>
                  {(route) => (
                    <p>
                      {route.before && route.before + " → "}
                      <code>{route.after}</code>
                    </p>
                  )}
                </For>
                <For each={plan().findings}>
                  {(item) => (
                    <p role="alert">
                      {item.source} · {item.message}
                    </p>
                  )}
                </For>
                <For each={plan().files}>{(file) => <FileDiff {...file} />}</For>
                <div class="docs-studio-actions">
                  <Button
                    data-agent-confirm="Writes reviewed page files"
                    data-variant="solid"
                    disabled={busy()}
                    onClick={() => void submit(true)}
                  >
                    {action() === "new" ? "Create page" : "Apply move"}
                  </Button>
                </div>
              </div>
            )}
          </Show>
        </Show>
      </Show>
    </>
  )
}
