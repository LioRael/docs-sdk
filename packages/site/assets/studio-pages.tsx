import { createSignal, For, Show, onCleanup, untrack } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import {
  call,
  Check,
  Choice,
  Confirm,
  download,
  FileDiff,
  Icon,
  TextField,
  type Settings,
} from "./studio-controls.tsx"
import { request, Workbench, type Page } from "./workbench-editor.tsx"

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
  select(page: Page): void
  guard(check?: () => boolean): void
  refresh(file?: string): Promise<void>
  preview(): void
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
  let clean: (() => boolean) | undefined
  function canLeave() {
    return !busy() && !(action() && (path() || title())) && (clean?.() ?? true)
  }
  untrack(() => props.guard(canLeave))
  onCleanup(() => props.guard())

  function change(next?: Action) {
    if (clean && !clean()) {
      setError("Save or discard the current page draft first.")
      return
    }
    setTitle("")
    setPath("")
    setError("")
    setReview(undefined)
    setAction(next)
  }
  async function manageArchive(item?: Archived, restore = false) {
    if (busy()) return
    if (clean && !clean()) {
      setError("Save or discard the current draft first.")
      return
    }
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
    if (busy()) return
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
      setBusy(false)
    }
  }
  return (
    <>
      <div class="row">
        <h1>
          {action()
            ? {
                new: "New page",
                move: "Move page",
                archive: "Archive page",
                archives: "Archived pages",
              }[action()!]
            : "Pages"}
        </h1>
        <Show when={!action()}>
          <div class="actions">
            <Button disabled={busy()} onClick={() => void manageArchive(undefined, true)}>
              Archived pages
            </Button>
            <Button disabled={busy() || !props.page?.file} onClick={() => void manageArchive()}>
              Archive page
            </Button>
            <Button disabled={!props.page} onClick={props.preview}>
              Visual editor
            </Button>
            <Button disabled={!props.page?.file} onClick={() => change("move")}>
              Move page
            </Button>
            <Button data-variant="solid" onClick={() => change("new")}>
              <Icon name="add" />
              New page
            </Button>
          </div>
        </Show>
      </div>
      <Show when={error()}>
        <p role="alert">{error()}</p>
      </Show>
      <Show
        when={action()}
        fallback={
          <Workbench
            studio={{
              pages: props.pages,
              initial: props.page?.key,
              selected: props.select,
              download,
              guard: (check) => {
                clean = check
              },
              saved: () => void props.refresh(),
            }}
          />
        }
      >
        <Show when={action() === "archive" || action() === "archives"}>
          <div class="actions">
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
                <div class="actions">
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
            <div class="item-list">
              <For each={archives()} fallback={<p class="empty">No local archives.</p>}>
                {(item) => (
                  <div class="item">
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
          <fieldset class="panel stack" disabled={busy()}>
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
            <div class="actions">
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
              <div class="stack">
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
                <div class="actions">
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
