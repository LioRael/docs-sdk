import { observeSidebarRows } from "./sidebar-controls.js"
import { Portal } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import { Field, FieldLabel, FieldDescription } from "@ui-sdk/solid/field"
import { Input } from "@ui-sdk/solid/input"
import {
  createMenuController,
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@ui-sdk/solid/menu"
import { Popover, PopoverContent, PopoverTitle } from "@ui-sdk/solid/popover"
import { createMemo, createSignal, For, onCleanup, Show } from "solid-js"

import { SidebarOrganizer, type NavigationRequest } from "./sidebar-organizer.js"

type Request = <T>(operation: string, payload: unknown) => Promise<T>
type Page = {
  route: string
  title: string
  file?: string
  identity: { dimensions: Record<string, string> }
}
type Row = { page: Page; slot: HTMLElement; trigger?: HTMLElement }
type GroupCreation = { group: string; anchor: HTMLElement }
type Action = "create" | "rename" | "hide"
type Creation = { review: string; route: string }
type Draft = { file: string; expected: string; candidate: string }

const sidebarSelector = '[data-docs-nav="sidebar"], [data-docs-nav="mobile-sidebar"]'

const icons = {
  more: "M4 8h.01M8 8h.01M12 8h.01",
  plus: "M8 3v10M3 8h10",
  rename: "m3 10-.5 3.5L6 13l7-7a1.7 1.7 0 0 0-2.4-2.4L3 10Zm6-4.5 2.5 2.5",
  hide: "M3 8h10",
  check: "m3.5 8 3 3 6-6",
  close: "m4.5 4.5 7 7m0-7-7 7",
}

function SidebarIcon(props: { name: keyof typeof icons }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width={props.name === "more" ? 1.9 : 1.3}
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d={icons[props.name]} />
    </svg>
  )
}

function pageSlug(title: string) {
  return title
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-/, "")
    .slice(0, 70)
    .replace(/-$/, "")
}

export function SidebarEditor(props: {
  text(english: string, chinese: string): string
  request: Request
  blocked(): boolean
  setWriting(writing: boolean): void
  setDrafting(drafting: boolean): void
  refresh(route: string): void
}) {
  const text = props.text
  const menu = createMenuController<Row>()
  const [organizers, setOrganizers] = createSignal<HTMLElement[]>([])
  const [navigationDirty, setNavigationDirty] = createSignal(false)
  const [navigationReady, setNavigationReady] = createSignal(false)
  const [navigationSupported, setNavigationSupported] = createSignal(false)
  const [navigationRequest, setNavigationRequest] = createSignal<NavigationRequest>()
  const [rows, setRows] = createSignal<Row[]>([])
  const [target, setTarget] = createSignal<Row>()
  const [groupCreation, setGroupCreation] = createSignal<GroupCreation>()
  const [action, setAction] = createSignal<Action>("create")
  const [title, setTitle] = createSignal("")
  const [slug, setSlug] = createSignal("")
  const [customSlug, setCustomSlug] = createSignal(false)
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal("")
  const bindings = new Map<HTMLAnchorElement, Row>()
  const lifetime = new AbortController()
  let observer: MutationObserver | undefined
  const rowAlignment = observeSidebarRows()
  const locked = () => busy() || props.blocked() || navigationDirty()
  function setSidebarDraft(dirty: boolean) {
    setNavigationDirty(dirty)
    props.setDrafting(dirty)
  }
  const hasEditions = (page?: Page) => !!Object.keys(page?.identity.dimensions ?? {}).length
  const validSlug = () => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug()) && slug() !== "index"
  const canSubmit = () =>
    !locked() &&
    (action() === "hide" || (!!title().trim() && (action() !== "create" || validSlug())))

  void props
    .request<Page[]>("pages", {})
    .then((pages) => {
      if (lifetime.signal.aborted) return
      const byRoute = new Map(
        pages.filter((page) => /\.mdx?$/.test(page.file ?? "")).map((page) => [page.route, page]),
      )
      const sidebars = document.querySelectorAll<HTMLElement>(sidebarSelector)
      setOrganizers(
        Array.from(sidebars, (sidebar) => {
          const mount = document.createElement("div")
          mount.className = "docs-dev-sidebar-organize-mount"
          sidebar.prepend(mount)
          return mount
        }),
      )
      function sync() {
        for (const [link, row] of bindings) {
          if (link.isConnected && link.nextElementSibling === row.slot) continue
          rowAlignment.unobserve(link)
          row.slot.remove()
          link.removeAttribute("data-docs-dev-sidebar-link")
          bindings.delete(link)
        }
        for (const sidebar of sidebars) {
          for (const link of sidebar.querySelectorAll<HTMLAnchorElement>(
            'a[href^="/"]:not([href^="//"])',
          )) {
            if (bindings.has(link) || link.hash || link.search || link.closest("[data-docs-toc]"))
              continue
            const page = byRoute.get(link.pathname)
            if (!page) continue
            const slot = document.createElement("div")
            slot.className = "docs-dev-sidebar-trigger-slot"
            rowAlignment.observe(link, slot)
            link.setAttribute("data-docs-dev-sidebar-link", "")
            link.after(slot)
            bindings.set(link, { page, slot })
          }
        }
        setRows([...bindings.values()])
      }
      function context(event: MouseEvent | KeyboardEvent) {
        if (!navigationReady()) return
        if (
          event instanceof KeyboardEvent &&
          !(event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey))
        )
          return
        const link =
          event.target instanceof Element &&
          event.target.closest<HTMLAnchorElement>("a[data-docs-dev-sidebar-link]")
        const row = link && bindings.get(link)
        if (!row) return
        event.preventDefault()
        const point = event instanceof MouseEvent && (event.clientX || event.clientY)
        void menu.open({
          payload: row,
          anchor: point ? { x: event.clientX, y: event.clientY } : (row.trigger ?? link),
          event,
          focus: "first",
        })
      }
      observer = new MutationObserver(sync)
      for (const sidebar of sidebars) {
        sidebar.addEventListener("contextmenu", context, { signal: lifetime.signal })
        sidebar.addEventListener("keydown", context, { signal: lifetime.signal })
        observer.observe(sidebar, { childList: true, subtree: true })
      }
      sync()
    })
    .catch(() => {})

  onCleanup(() => {
    lifetime.abort()
    observer?.disconnect()
    rowAlignment.disconnect()
    for (const mount of organizers()) mount.remove()
    for (const [link, row] of bindings) {
      row.slot.remove()
      link.removeAttribute("data-docs-dev-sidebar-link")
    }
  })

  function open(action: Action, row = menu.getPayload()) {
    if (!row || locked()) return
    setTitle(action === "rename" ? row.page.title : "")
    setSlug("")
    setCustomSlug(false)
    setError("")
    setGroupCreation(undefined)
    setAction(action)
    setTarget(row)
  }

  function createInGroup(group: string, anchor: HTMLElement) {
    if (locked()) return
    setTarget(undefined)
    setTitle("")
    setSlug("")
    setCustomSlug(false)
    setError("")
    setAction("create")
    setGroupCreation({ group, anchor })
  }

  function cancel(row?: Row) {
    if (busy()) return
    setTarget(undefined)
    const anchor = groupCreation()?.anchor
    setGroupCreation(undefined)
    queueMicrotask(() => (row?.trigger ?? anchor)?.focus({ preventScroll: true }))
  }

  function focusField(element: HTMLElement, select = false) {
    queueMicrotask(() => {
      if (!element.isConnected) return
      element.focus({ preventScroll: true })
      if (select && element instanceof HTMLInputElement) element.select()
    })
  }

  async function submit() {
    const row = target()
    const group = groupCreation()?.group
    const change = action()
    if ((!row && !group) || !canSubmit()) return
    setBusy(true)
    props.setWriting(true)
    setError("")
    try {
      let route = location.pathname
      if (change === "create") {
        const input = {
          route: row?.page.route ?? location.pathname,
          group,
          title: title(),
          slug: slug(),
        }
        const plan = await props.request<Creation>("sidebar-create-preview", input)
        const created = await props.request<Creation>("sidebar-create-apply", {
          ...input,
          review: plan.review,
        })
        route = created.route
      } else if (row) {
        const draft = await props.request<Draft>("sidebar-edit-draft", {
          route: row.page.route,
          kind: change,
          title: title(),
        })
        const { review } = await props.request<{ review: string }>("preview", draft)
        await props.request("apply", { ...draft, review })
      }
      props.refresh(route)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
      props.setWriting(false)
    }
  }

  function PageForm(form: { row?: Row }) {
    return (
      <form
        class={
          action() === "rename"
            ? "docs-dev-sidebar-inline"
            : action() === "create"
              ? form.row
                ? "docs-dev-sidebar-inline docs-preference-form docs-control-menu docs-control-menu--panel"
                : "docs-preference-form"
              : "docs-dev-sidebar-inline docs-control-menu docs-control-menu--panel"
        }
        data-action={action()}
        aria-label={
          action() === "rename"
            ? text("Rename page", "重命名页面")
            : action() === "create"
              ? text("New page in this group", "在此分组中新建页面")
              : text("Remove from automatic navigation", "从自动导航中移除")
        }
        aria-busy={busy() ? "true" : undefined}
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !event.isComposing && !busy()) {
            event.preventDefault()
            event.stopPropagation()
            cancel(form.row)
          }
        }}
      >
        <Show when={action() === "rename"}>
          <div class="docs-dev-sidebar-rename">
            <Input
              ref={(element) => focusField(element, true)}
              aria-label={text("Page title", "页面标题")}
              value={title()}
              maxlength={200}
              readonly={busy()}
              onValueChange={setTitle}
            />
            <Button
              type="submit"
              aria-label={text("Save title", "保存标题")}
              title={text("Save title", "保存标题")}
              disabled={!canSubmit()}
            >
              <SidebarIcon name="check" />
            </Button>
            <Button
              type="button"
              aria-label={text("Cancel rename", "取消重命名")}
              title={text("Cancel rename", "取消重命名")}
              disabled={busy()}
              onClick={() => cancel(form.row)}
            >
              <SidebarIcon name="close" />
            </Button>
          </div>
        </Show>
        <Show when={action() === "create"}>
          <div class="docs-preference-heading">
            <Show
              when={!form.row}
              fallback={<h2 class="docs-preference-title">{text("New page", "新建页面")}</h2>}
            >
              <PopoverTitle class="docs-preference-title">
                {text("New page", "新建页面")}
              </PopoverTitle>
            </Show>
          </div>
          <div class="docs-preference-group">
            <Field class="docs-preference-row" name="title">
              <FieldLabel>{text("Page title", "页面标题")}</FieldLabel>
              <Input
                ref={(element) => focusField(element)}
                value={title()}
                placeholder={text("Untitled page", "无标题页面")}
                maxlength={200}
                readonly={busy()}
                onValueChange={(value) => {
                  setTitle(value)
                  if (!customSlug()) setSlug(pageSlug(value))
                }}
              />
            </Field>
            <Field class="docs-preference-row docs-dev-slug" name="slug">
              <FieldLabel>{text("URL name", "网址名称")}</FieldLabel>
              <Input
                value={slug()}
                placeholder="my-page"
                maxlength={70}
                readonly={busy()}
                onValueChange={(value) => {
                  setSlug(value)
                  setCustomSlug(true)
                }}
              />
              <Show when={(title().trim() || slug()) && !validSlug()}>
                <FieldDescription role="status">
                  {slug() === "index"
                    ? text("Choose a name other than index.", "index 是保留名称，请换一个。")
                    : text(
                        "Use lowercase letters and digits separated by hyphens, like my-page.",
                        "用小写英文字母或数字填写，单词间用短横线连接，例如 my-page。",
                      )}
                </FieldDescription>
              </Show>
            </Field>
          </div>
        </Show>
        <Show when={action() === "hide"}>
          <p>
            {text(
              "Hide this link? The page and its URL stay available.",
              "隐藏此链接？页面和原网址仍可访问。",
            )}
          </p>
        </Show>
        <Show when={error()}>
          <p class="docs-dev-sidebar-error" role="status">
            {error()}
          </p>
        </Show>
        <Show when={action() !== "rename"}>
          <div
            class={action() === "create" ? "docs-preference-actions" : "docs-dev-sidebar-actions"}
          >
            <Button
              class={action() === "create" ? "docs-preference-action" : undefined}
              ref={(element) => {
                if (action() === "hide") focusField(element)
              }}
              type="button"
              disabled={busy()}
              onClick={() => cancel(form.row)}
            >
              {text("Cancel", "取消")}
            </Button>
            <Button
              class={action() === "create" ? "docs-preference-action" : undefined}
              type="submit"
              data-primary=""
              disabled={!canSubmit()}
            >
              {busy()
                ? action() === "hide"
                  ? text("Hiding…", "正在隐藏…")
                  : text("Creating…", "正在创建…")
                : action() === "hide"
                  ? text("Hide link", "隐藏链接")
                  : text("Create page", "创建页面")}
            </Button>
          </div>
        </Show>
      </form>
    )
  }

  const firstUngrouped = createMemo(() => {
    const sidebars = new Set<Element>()
    return new Set(
      rows().filter(({ page, slot }) => {
        const sidebar = slot.closest(sidebarSelector)
        if (
          !sidebar ||
          sidebars.has(sidebar) ||
          (navigationSupported() &&
            slot.closest(
              '.nav-folder, .nav-group[data-docs-nav-key]:not([data-docs-nav-key=""])',
            )) ||
          hasEditions(page)
        )
          return false
        sidebars.add(sidebar)
        return true
      }),
    )
  })

  return (
    <>
      <Show when={organizers().length}>
        <SidebarOrganizer
          {...props}
          mounts={organizers()}
          navigationRequest={navigationRequest()}
          createPage={createInGroup}
          setDirty={setSidebarDraft}
          ready={(supported) => {
            setNavigationSupported(supported)
            setNavigationReady(true)
          }}
        />
      </Show>
      <Popover
        open={!!groupCreation()}
        onOpenChange={(open, detail) => {
          if (open) return
          if (busy()) detail.cancel()
          else cancel()
        }}
      >
        <PopoverContent
          anchor={groupCreation()?.anchor}
          aria-label={text("New page", "新建页面")}
          align="end"
          sideOffset={4}
          class="docs-control-menu docs-preference-popover docs-dev-group-create"
        >
          <PageForm />
        </PopoverContent>
      </Popover>
      <For each={navigationReady() ? rows() : []}>
        {(row) => (
          <Portal mount={row.slot}>
            <Show when={target() !== row || action() !== "rename"}>
              <div class="docs-dev-sidebar-anchor">
                <Show when={firstUngrouped().has(row)}>
                  <Button
                    class="docs-dev-sidebar-trigger docs-dev-sidebar-new-page"
                    aria-label={text("New page", "新建页面")}
                    title={text("New page", "新建页面")}
                    disabled={locked()}
                    onClick={() => open("create", row)}
                  >
                    <SidebarIcon name="plus" />
                  </Button>
                </Show>
                <MenuTrigger
                  ref={(element) => {
                    row.trigger = element
                  }}
                  controller={menu}
                  payload={row}
                  class="docs-dev-sidebar-trigger"
                  aria-label={text(`Actions for ${row.page.title}`, `「${row.page.title}」的操作`)}
                >
                  <SidebarIcon name="more" />
                </MenuTrigger>
              </div>
            </Show>
            <Show when={target() === row}>
              <PageForm row={row} />
            </Show>
          </Portal>
        )}
      </For>
      <Menu controller={menu}>
        <MenuContent<Row>
          align="end"
          sideOffset={4}
          class="docs-control-menu docs-control-menu--actions docs-dev-sidebar-menu"
          data-handoff={target() ? "" : undefined}
        >
          {(state) => (
            <>
              <Show when={navigationDirty()}>
                <p class="docs-dev-sidebar-menu-hint">
                  {text("Navigation is updating…", "正在更新导航…")}
                </p>
              </Show>
              <Show when={props.blocked()}>
                <p class="docs-dev-sidebar-menu-hint">
                  {text("Save or discard the page draft first.", "请先保存或放弃正文修改。")}
                </p>
              </Show>
              <Show when={!locked() && hasEditions(state.payload?.page)}>
                <p class="docs-dev-sidebar-menu-hint">
                  {text(
                    "Add pages for this edition in its source folder.",
                    "请在这个版本的源码目录下新建页面。",
                  )}
                </p>
              </Show>
              <MenuItem
                value="create"
                disabled={locked() || hasEditions(state.payload?.page)}
                onSelect={() => open("create")}
              >
                <SidebarIcon name="plus" />
                {text("New page", "新建页面")}
              </MenuItem>
              <MenuItem value="rename" disabled={locked()} onSelect={() => open("rename")}>
                <SidebarIcon name="rename" />
                {text("Rename", "重命名")}
              </MenuItem>
              <Show when={navigationSupported()}>
                <MenuItem
                  value="move"
                  disabled={busy()}
                  onSelect={() => {
                    const row = menu.getPayload()
                    if (row?.trigger)
                      setNavigationRequest({
                        action: "move",
                        route: row.page.route,
                        anchor: row.trigger,
                      })
                  }}
                >
                  {text("Move", "移动")}
                </MenuItem>
                <MenuItem
                  value="new-group"
                  disabled={locked()}
                  onSelect={() => {
                    const anchor = menu.getPayload()?.trigger
                    if (anchor) setNavigationRequest({ action: "new-group", anchor })
                  }}
                >
                  {text("New group at top level", "新建顶层分组")}
                </MenuItem>
              </Show>
              <MenuSeparator />
              <MenuItem value="hide" disabled={locked()} onSelect={() => open("hide")}>
                <SidebarIcon name="hide" />
                {text("Hide from navigation", "从导航中隐藏")}
              </MenuItem>
            </>
          )}
        </MenuContent>
      </Menu>
    </>
  )
}
