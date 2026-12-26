import { request } from "./workbench-request.ts"
import { createMemo, createSignal, For, Show, onCleanup, untrack } from "solid-js"
import { Menu, MenuTrigger, MenuContent, MenuItem } from "@ui-sdk/solid/menu"
import { Tooltip, TooltipTrigger, TooltipContent } from "@ui-sdk/solid/tooltip"
import { text, Icon, ActionLabel, FilePath } from "./studio-elements.tsx"
import { Preview as DevicePreview } from "./studio-preview.tsx"
import { LocalDrafts } from "./studio-recovery.tsx"
import { openSettings } from "./studio-settings.tsx"
import { Button } from "@ui-sdk/solid/button"
import { ScrollArea, ScrollAreaContent, ScrollAreaViewport } from "@ui-sdk/solid/scroll-area"
import {
  call,
  Check,
  Choice,
  Confirm,
  FileDiff,
  Search,
  TextField,
  type Settings,
} from "./studio-controls.tsx"
import type { Page } from "./workbench-editor.tsx"

type FileChange = { file: string; before: string | null; after: string | null }
type Preview = {
  review: string
  files: FileChange[]
  findings: { message: string; source: string }[]
  routes: { before?: string; after: string }[]
}

export function Pages(props: {
  dismissPanel(): void
  list: { query: string; filter: string; limit: number; scroll: number }
  pages: Page[]
  page?: Page
  settings: Settings
  edit(page: Page): void
  source(page: Page, trigger: HTMLElement): void
  reserve(): boolean
  release(): void
  guard(check: () => string | undefined): () => void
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
  const list = untrack(() => props.list)
  const [query, setQuery] = createSignal(list.query)
  const [filter, setFilter] = createSignal(list.filter)
  const [limit, setLimit] = createSignal(list.limit)
  onCleanup(() => {
    list.query = query()
    list.filter = filter()
    list.limit = limit()
  })
  const filtered = createMemo(() => {
    const term = query().toLowerCase().trim()
    const locale = props.page?.identity.dimensions.locale
    const ranked: { page: Page; score: number }[] = []
    for (const page of props.pages) {
      if (filter() !== "all" && filter() !== (page.file ? "local" : "generated")) continue
      const title = page.title.toLowerCase()
      const match = title.indexOf(term)
      if (match < 0 && ![page.file, page.route, page.key].join(" ").toLowerCase().includes(term))
        continue
      const position = !term || title === term ? 0 : match === 0 ? 1 : match > 0 ? 2 : 3
      ranked.push({
        page,
        score: position * 2 + Number(page.identity.dimensions.locale !== locale),
      })
    }
    return ranked.sort((a, b) => a.score - b.score).map(({ page }) => page)
  })
  let results: HTMLDivElement | undefined
  let search: HTMLInputElement | undefined
  function updateList(write: (value: string) => void, value: string) {
    write(value)
    setLimit(30)
    list.scroll = 0
    if (results) results.scrollTop = 0
  }
  function pick(event: KeyboardEvent) {
    if (event.isComposing || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey)
      return
    if (event.key === "ArrowDown") {
      event.preventDefault()
      results?.querySelector<HTMLButtonElement>(".docs-studio-page-row")?.focus()
    } else if (event.key === "Enter" && query().trim() && filtered()[0]) {
      event.preventDefault()
      props.edit(filtered()[0]!)
    }
  }
  function moveFocus(event: KeyboardEvent) {
    if (
      !results ||
      event.isComposing ||
      event.altKey ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      !(event.target instanceof HTMLButtonElement) ||
      !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)
    )
      return
    const rows = Array.from(
      results.querySelectorAll<HTMLButtonElement>(".docs-studio-page-row, .docs-studio-more"),
    )
    const index = rows.indexOf(event.target)
    if (index < 0) return
    event.preventDefault()
    if (event.key === "ArrowUp" && !index) search?.focus()
    else if (event.key === "Home") rows[0]?.focus()
    else if (event.key === "End") rows.at(-1)?.focus()
    else rows[index + (event.key === "ArrowDown" ? 1 : -1)]?.focus()
  }
  function leaveReason() {
    if (busy()) return text("Wait for the page operation to finish.", "请等待页面操作完成。")
    if (action() && (path() || title()))
      return review()
        ? text(
            "Apply these changes or go back to edit the details.",
            "请确认修改，或返回修改信息。",
          )
        : text("Finish or cancel this form before leaving.", "请先完成或取消当前操作。")
  }
  const unregister = untrack(() => props.guard(leaveReason))
  if (unregister) onCleanup(unregister)

  function change(next?: Action) {
    setTitle("")
    setFormat("markdown")
    setRedirect(true)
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

  function focusPanel(element: HTMLElement) {
    requestAnimationFrame(() => {
      if (!element.isConnected) return
      element.closest(".docs-dev-editor")?.scrollTo({ top: 0 })
      const target = element.querySelector("input") ?? element
      target.focus({ preventScroll: true })
    })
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
      <div class="docs-studio-row docs-studio-page-title">
        <Show
          when={action()}
          fallback={
            <>
              <div>
                <h2>{props.page?.title ?? text("This page", "当前页面")}</h2>
                <small>
                  <FilePath
                    value={props.page?.file ?? props.page?.origin?.source ?? location.pathname}
                  />
                </small>
              </div>
              <Show
                when={props.settings.editor && !props.editing && props.page?.file?.match(/\.mdx?$/)}
              >
                <Button data-variant="solid" onClick={() => props.edit(props.page!)}>
                  <ActionLabel full={text("Edit page", "编辑页面")} short={text("Edit", "编辑")} />
                </Button>
              </Show>
              <Menu
                onAction={(value) => {
                  if (value === "move") change("move")
                  if (value === "archive") void manageArchive()
                  if (value === "archives") void manageArchive(undefined, true)
                }}
              >
                <MenuTrigger
                  aria-label={text("Page actions", "页面操作")}
                  class="docs-studio-icon"
                  disabled={busy()}
                >
                  <Icon name="more" />
                </MenuTrigger>
                <MenuContent
                  class="docs-control-menu docs-control-menu--actions"
                  align="end"
                  sideOffset={4}
                >
                  <MenuItem value="move" disabled={!props.page?.file}>
                    {text("Move page", "移动页面")}
                  </MenuItem>
                  <MenuItem value="archive" disabled={!props.page?.file}>
                    {text("Archive page", "归档页面")}
                  </MenuItem>
                  <MenuItem value="archives">{text("Archived pages", "已归档页面")}</MenuItem>
                </MenuContent>
              </Menu>
            </>
          }
        >
          {(name) => (
            <strong>
              {
                {
                  new: text("New page", "新建页面"),
                  move: text("Move page", "移动页面"),
                  archive: text("Archive page", "归档页面"),
                  archives: text("Archived pages", "已归档页面"),
                }[name()]
              }
            </strong>
          )}
        </Show>
      </div>
      <Show when={error()}>
        <p ref={focusPanel} tabindex={-1} role="alert">
          {error()}
        </p>
      </Show>
      <Show
        when={action()}
        fallback={
          <>
            <LocalDrafts pages={props.pages} source={props.source} close={props.dismissPanel} />
            <div class="docs-studio-actions docs-studio-page-tools">
              <Show when={props.page}>
                {(page) => (
                  <>
                    <Show when={page().file?.match(/\.mdx?$/)}>
                      <Button
                        onClick={(event) => {
                          if (openSettings(event.currentTarget, page())) props.dismissPanel()
                          else
                            setError(
                              text(
                                "Save or keep your page draft first.",
                                "请先保存或保留正文草稿。",
                              ),
                            )
                        }}
                      >
                        <Icon name="settings" />
                        <ActionLabel
                          full={text("Page settings", "页面设置")}
                          short={text("Settings", "设置")}
                        />
                      </Button>
                    </Show>
                    <Button
                      data-source=""
                      onClick={(event) => props.source(page(), event.currentTarget)}
                    >
                      <Icon name="source" />
                      <ActionLabel
                        full={
                          page().file
                            ? text("View source", "查看源码")
                            : text("Create source", "创建源码")
                        }
                        short={
                          page().file ? text("Source", "源码") : text("Add source", "创建源码")
                        }
                      />
                    </Button>
                  </>
                )}
              </Show>
              <DevicePreview
                route={location.pathname + location.search}
                dismissPanel={props.dismissPanel}
              />
            </div>
            <div class="docs-studio-row docs-studio-filters">
              <Search
                label={text("Find a page", "查找页面")}
                placeholder={text("Find a page", "搜索页面")}
                value={query()}
                change={(value) => updateList(setQuery, value)}
                input={(field) => {
                  search = field
                }}
                pick={pick}
              />
              <Choice
                hiddenLabel
                label={text("Source type", "来源类型")}
                value={filter()}
                change={(value) => updateList(setFilter, value)}
                items={[
                  { value: "all", label: text("All pages", "全部页面") },
                  { value: "local", label: text("Authored", "手写页面") },
                  { value: "generated", label: text("Generated", "生成页面") },
                ]}
              />
              <Tooltip type="description" closeDelay={120}>
                <Button
                  class="docs-studio-icon"
                  aria-label={text("New page", "新建页面")}
                  render={(trigger) => <TooltipTrigger {...trigger} />}
                  disabled={busy()}
                  onClick={() => change("new")}
                >
                  <Icon name="add" />
                </Button>
                <TooltipContent sideOffset={6}>{text("New page", "新建页面")}</TooltipContent>
              </Tooltip>
            </div>
            <ScrollArea class="docs-studio-list">
              <ScrollAreaViewport
                role="region"
                aria-label={text("Page results", "页面列表")}
                ref={(element) => {
                  results = element
                  if (list.scroll)
                    requestAnimationFrame(() => {
                      if (element.isConnected) element.scrollTop = list.scroll
                    })
                }}
                onKeyDown={moveFocus}
                onScroll={(event) => {
                  list.scroll = event.currentTarget.scrollTop
                }}
                class="docs-studio-page-list"
              >
                <ScrollAreaContent>
                  <For
                    each={filtered().slice(0, limit())}
                    fallback={
                      <div class="docs-studio-empty">
                        <Icon name="search" />
                        <strong>{text("No matching pages", "没有匹配的页面")}</strong>
                        <p>
                          {text(
                            "Try another title or path, or change the source type.",
                            "试试其他标题、路径或来源类型。",
                          )}
                        </p>
                        <Button
                          onClick={() => {
                            updateList(setQuery, "")
                            setFilter("all")
                            search?.focus()
                          }}
                        >
                          {text("Clear filters", "清除筛选")}
                        </Button>
                      </div>
                    }
                  >
                    {(page) => (
                      <div class="docs-studio-item">
                        <Button
                          class="docs-studio-page-row"
                          aria-current={props.page?.key === page.key ? "page" : undefined}
                          onClick={() => props.edit(page)}
                        >
                          <Icon name={props.page?.key === page.key ? "check" : "page"} />
                          <span>
                            {page.title}
                            <small>
                              <FilePath value={page.route} />
                            </small>
                          </span>
                        </Button>
                        <a
                          class="docs-studio-icon"
                          href={"/__docs/inspect?route=" + encodeURIComponent(page.route)}
                          target="_blank"
                          rel="noreferrer"
                          title={text("View source evidence", "查看来源依据")}
                          aria-label={text(
                            "Evidence for " + page.title,
                            "查看「" + page.title + "」的来源依据",
                          )}
                        >
                          <Icon name="launch" />
                        </a>
                      </div>
                    )}
                  </For>
                  <Show when={filtered().length > limit()}>
                    <Button
                      class="docs-studio-more"
                      onClick={() => {
                        const index = limit()
                        setLimit(index + 30)
                        requestAnimationFrame(() => {
                          results
                            ?.querySelectorAll<HTMLButtonElement>(".docs-studio-page-row")
                            [index]?.focus()
                        })
                      }}
                    >
                      {text("More pages", "更多页面")}
                    </Button>
                  </Show>
                </ScrollAreaContent>
              </ScrollAreaViewport>
            </ScrollArea>
          </>
        }
      >
        <Show when={action() === "archive" || action() === "archives"}>
          <div class="docs-studio-actions">
            <Button disabled={busy()} onClick={() => change()}>
              <Icon name="back" /> {text("Back to pages", "返回页面")}
            </Button>
          </div>
          <Show when={action() === "archive" && archive()}>
            {(item) => (
              <>
                <p>
                  {text(
                    "These routes will disappear from the next build. To keep old links working, move the page with a redirect.",
                    "下次构建将移除以下路径。如需保留旧链接，请移动页面并设置重定向。",
                  )}
                </p>
                <For each={item().removed}>{(route) => <code>{route}</code>}</For>
                <FileDiff file={item().file} before={item().source} after={null} />
                <div class="docs-studio-actions">
                  <Confirm
                    destructive
                    title={text("Remove this page from the project?", "从项目中移除此页面？")}
                    trigger={text("Archive reviewed page", "归档已审阅的页面")}
                    confirm={text("Remove source", "移除源文件")}
                    description={text(
                      "The source file will be removed. You can restore it on this machine from Archived pages.",
                      "将移除源文件。之后可以在本机从「已归档页面」恢复。",
                    )}
                    busy={busy()}
                    action={() => void manageArchive(item())}
                  />
                </div>
              </>
            )}
          </Show>
          <Show when={action() === "archives"}>
            <div class="docs-studio-item-list">
              <For
                each={archives()}
                fallback={
                  <p class="docs-studio-empty">
                    {text("No local archives.", "本机还没有归档页面。")}
                  </p>
                }
              >
                {(item) => (
                  <div class="docs-studio-item">
                    <div>
                      <strong>{item.file}</strong>
                      <small>{item.review.slice(0, 12)}</small>
                    </div>
                    <Confirm
                      title={text("Restore this page?", "恢复此页面？")}
                      trigger={text("Restore page", "恢复页面")}
                      confirm={text("Restore file", "恢复文件")}
                      description={text(
                        "Restore the original file at " + item.file + " and verify the project.",
                        "将原始文件恢复到 " + item.file + " 并检查项目。",
                      )}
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
          <Show when={!review()}>
            <form
              onSubmit={(event) => {
                event.preventDefault()
                if (path().trim()) void submit(false)
              }}
            >
              <fieldset
                ref={focusPanel}
                class="docs-studio-panel docs-studio-stack"
                disabled={busy()}
              >
                <Show
                  when={action() === "new"}
                  fallback={
                    <p>
                      {text("Move ", "移动 ")}
                      <code>{props.page?.route}</code>
                      {text(" and update local references.", " 并更新本地引用。")}
                    </p>
                  }
                >
                  <TextField
                    label={text("Page title", "页面标题")}
                    value={title()}
                    change={set(setTitle)}
                    placeholder={text("Install the SDK", "安装 SDK")}
                  />
                  <Choice
                    label={text("File format", "文件格式")}
                    value={format()}
                    change={set(setFormat)}
                    items={[
                      { value: "markdown", label: "Markdown" },
                      { value: "mdx", label: "MDX" },
                      { value: "json", label: text("JSON document", "JSON 文档") },
                    ]}
                  />
                </Show>
                <TextField
                  label={text("Page path", "页面路径")}
                  value={path()}
                  change={set(setPath)}
                  placeholder="guide/install"
                />
                <Show when={action() === "move"}>
                  <Check
                    label={text("Redirect the old URL", "重定向旧网址")}
                    checked={redirect()}
                    change={set(setRedirect)}
                  />
                </Show>
                <div class="docs-studio-actions docs-studio-trailing">
                  <Button type="button" disabled={busy()} onClick={() => change()}>
                    {text("Cancel", "取消")}
                  </Button>
                  <Button type="submit" data-variant="solid" disabled={busy() || !path().trim()}>
                    {busy() ? text("Checking…", "正在检查…") : text("Review files", "审阅文件")}
                  </Button>
                </div>
              </fieldset>
            </form>
          </Show>
          <Show when={review()}>
            {(plan) => (
              <div
                ref={focusPanel}
                role="region"
                aria-label={text("File changes", "文件变更")}
                tabindex={-1}
                class="docs-studio-stack docs-studio-plan"
              >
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
                <div class="docs-studio-actions docs-studio-source-actions">
                  <Button
                    disabled={busy()}
                    onClick={() => {
                      setReview(undefined)
                      setError("")
                    }}
                  >
                    <Icon name="back" />
                    {text("Edit details", "修改信息")}
                  </Button>
                  <Button
                    data-agent-confirm={text("Writes reviewed page files", "写入已审阅的页面文件")}
                    data-variant="solid"
                    disabled={busy()}
                    onClick={() => void submit(true)}
                  >
                    {action() === "new"
                      ? text("Create page", "创建页面")
                      : text("Apply move", "确认移动")}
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
