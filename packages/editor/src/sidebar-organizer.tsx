import { observeSidebarRows } from "./sidebar-controls.js"
import { Portal } from "@solidjs/web"
import { subtreeEnd, type TreeReorderRow } from "@ui-sdk/core"
import { Button } from "@ui-sdk/solid/button"
import { Input } from "@ui-sdk/solid/input"
import { createMenuController, Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/solid/menu"
import { Popover, PopoverContent } from "@ui-sdk/solid/popover"
import {
  Toast,
  ToastAction,
  ToastDescription,
  ToastRegion,
  ToastTitle,
  createToaster,
} from "@ui-sdk/solid/toast"
import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js"

type Row = TreeReorderRow & { title: string; document?: string; route?: string }
type DropPosition = "before" | "inside" | "after"
type GroupControl = { key: string; title: string; mount: HTMLElement; trigger?: HTMLElement }
type GroupDraft = { key?: string; parent?: string; anchor?: HTMLElement }
export type NavigationRequest =
  | { action: "move"; route: string; anchor: HTMLElement }
  | { action: "new-group"; anchor: HTMLElement }
type Sidebar = { revision: string; rows: Row[] }
const navigationUndoKey = "docs-sdk:sidebar-undo"

export function SidebarOrganizer(props: {
  text(english: string, chinese: string): string
  request: <T>(operation: string, payload: unknown) => Promise<T>
  mounts: HTMLElement[]
  blocked(): boolean
  setWriting(value: boolean): void
  setDirty(value: boolean): void
  ready(supported: boolean): void
  refresh(route: string): void
  createPage(group: string, anchor: HTMLElement): void
  navigationRequest?: NavigationRequest
}) {
  const text = props.text
  const [original, setOriginal] = createSignal<Sidebar>()
  const [rows, setRows] = createSignal<Row[]>([])
  const [name, setName] = createSignal("")
  const [group, setGroup] = createSignal<GroupDraft>()
  const [busy, setBusy] = createSignal(false)
  const toast = createToaster()
  const [dragging, setDragging] = createSignal(false)
  const [moving, setMoving] = createSignal<{ key: string; anchor: HTMLElement }>()
  const [search, setSearch] = createSignal("")
  const [groupControls, setGroupControls] = createSignal<GroupControl[]>([])
  const groupMenu = createMenuController<GroupControl>()
  const editableRows = new Map<HTMLElement, { key: string; draggable: string | null }>()
  const groupSlots = new Map<HTMLElement, GroupControl>()
  let dragSource: string | undefined
  let dropTarget: HTMLElement | undefined
  let observer: MutationObserver | undefined
  const rowAlignment = observeSidebarRows()
  const undoMoves: (() => void)[] = []
  const insertion = document.createElement("span")
  insertion.className = "docs-dev-navigation-insertion"
  insertion.setAttribute("aria-hidden", "true")
  const byKey = createMemo(() => new Map(rows().map((row) => [row.key, row])))
  const dirty = createMemo(
    () => !!original() && JSON.stringify(rows()) !== JSON.stringify(original()?.rows),
  )
  let live = true
  const lifetime = new AbortController()
  onCleanup(() => {
    live = false
    lifetime.abort()
    toast.dismiss()
    observer?.disconnect()
    rowAlignment.disconnect()
    clearDrop()
    restoreMoves()
    insertion.remove()
    for (const [element, row] of editableRows) {
      element.removeAttribute("data-docs-sidebar-drag")
      if (row.draggable === null) element.removeAttribute("draggable")
      else element.setAttribute("draggable", row.draggable)
    }
    for (const control of groupSlots.values()) control.mount.remove()
    props.setDirty(false)
  })

  createEffect(dirty, (value) => props.setDirty(value))
  createEffect(
    () => props.navigationRequest,
    (request) => {
      if (request?.action === "new-group") editGroup({ anchor: request.anchor })
      if (request?.action === "move") {
        const row = rows().find(({ route }) => route === request.route)
        if (row) openMove(row.key, request.anchor)
      }
    },
  )

  async function load() {
    let supported = false
    try {
      const result = await props.request<Sidebar | { unavailable: string }>("sidebar-organize", {
        probe: true,
      })
      if (!live || "unavailable" in result) return
      supported = true
      setOriginal(result)
      setRows(result.rows)
      bindVisibleSidebar(result.rows)
      try {
        const pending = sessionStorage.getItem(navigationUndoKey)
        sessionStorage.removeItem(navigationUndoKey)
        if (pending) {
          const undo = JSON.parse(pending) as Sidebar
          if (undo.revision === result.revision)
            announceSaved(() => void save(undo.rows, { reload: true, undone: true }))
        }
      } catch {}
    } catch {
      // The existing sidebar continues to provide page actions for custom navigation.
    } finally {
      if (live) props.ready(supported)
    }
  }
  void load()

  function bindVisibleSidebar(tree: Row[]) {
    const sidebars = props.mounts.flatMap((mount) => mount.parentElement ?? [])
    const pages = new Map(tree.flatMap((row) => (row.route ? [[row.route, row] as const] : [])))
    const groups = tree.filter((row) => !row.document)
    function register(element: HTMLElement, row: Row) {
      if (editableRows.has(element)) return
      editableRows.set(element, { key: row.key, draggable: element.getAttribute("draggable") })
      element.dataset.docsSidebarDrag = ""
      if (element.getAttribute("draggable") !== "true") element.setAttribute("draggable", "true")
    }
    function sync() {
      for (const [element] of editableRows) if (!element.isConnected) editableRows.delete(element)
      for (const [element, control] of groupSlots) {
        if (element.isConnected) continue
        rowAlignment.unobserve(element)
        control.mount.remove()
        groupSlots.delete(element)
      }
      for (const sidebar of sidebars) {
        for (const link of sidebar.querySelectorAll<HTMLAnchorElement>(
          'a[href^="/"]:not([href^="//"])',
        )) {
          if (
            link.hash ||
            link.search ||
            link.closest(".docs-dev-sidebar-organize-mount,[data-docs-toc]")
          )
            continue
          const row = pages.get(link.pathname)
          if (row) register(link, row)
        }
        for (const label of sidebar.querySelectorAll<HTMLElement>(
          '.nav-folder > summary, .nav-folder > [data-slot="collapsible"] > [data-slot="collapsible-trigger"], .nav-folder > [data-docs-nav-fixed-label], .nav-group > p',
        )) {
          if (groupSlots.has(label)) continue
          const wrapper = label.closest<HTMLElement>("[data-docs-nav-key]")
          const id = wrapper?.dataset.docsNavKey ?? ""
          const name = label.textContent.trim()
          const matches = groups.filter((group) => group.title === name)
          const row =
            groups.find(
              ({ key }) => key === id || key === "group-" + id || key === "group-scope:" + id,
            ) ?? (matches.length === 1 ? matches[0] : undefined)
          if (!row || !label.parentElement) continue
          register(label, row)
          const mount = document.createElement("span")
          mount.className = "docs-dev-sidebar-group-slot"
          rowAlignment.observe(label, mount)
          label.after(mount)
          groupSlots.set(label, { key: row.key, title: row.title, mount })
        }
      }
      const controls = [...groupSlots.values()]
      setGroupControls((current) =>
        controls.length === current.length &&
        controls.every((control, index) => control === current[index])
          ? current
          : controls,
      )
    }
    observer = new MutationObserver(sync)
    for (const sidebar of sidebars) {
      observer.observe(sidebar, { childList: true, subtree: true })
      const opts = { signal: lifetime.signal }
      function groupContext(event: MouseEvent | KeyboardEvent) {
        if (
          event.defaultPrevented ||
          (event instanceof KeyboardEvent &&
            event.key !== "ContextMenu" &&
            !(event.shiftKey && event.key === "F10"))
        )
          return
        const element =
          event.target instanceof Element
            ? event.target.closest<HTMLElement>("[data-docs-sidebar-drag]")
            : null
        const group = element && groupSlots.get(element)
        if (!element || !group) return
        event.preventDefault()
        void groupMenu.open({
          payload: group,
          anchor:
            event instanceof MouseEvent && (event.clientX || event.clientY)
              ? { x: event.clientX, y: event.clientY }
              : element,
          event,
          focus: "first",
        })
      }
      sidebar.addEventListener("contextmenu", groupContext, opts)
      sidebar.addEventListener("keydown", groupContext, opts)
      sidebar.addEventListener(
        "dragstart",
        (event) => {
          const row = eventRow(event)
          if (!row || !event.dataTransfer) return
          if (props.blocked() || busy()) {
            event.preventDefault()
            return
          }
          dragSource = editableRows.get(row)?.key
          setDragging(!!dragSource)
          event.dataTransfer.effectAllowed = "move"
          event.dataTransfer.setData("text/plain", row.textContent.trim())
        },
        opts,
      )
      sidebar.addEventListener(
        "dragover",
        (event) => {
          const destination = dropDestination(event)
          if (!dragSource || !destination || !event.dataTransfer) {
            clearDrop()
            return
          }
          const { row, key, position } = destination
          if (
            !reordered(dragSource, key, position) ||
            !moveTargets(dragSource, key, position).length
          ) {
            clearDrop()
            return
          }
          event.preventDefault()
          event.dataTransfer.dropEffect = "move"
          pointInsertion(row, position)
        },
        opts,
      )
      sidebar.addEventListener(
        "dragleave",
        (event) => {
          if (!(event.relatedTarget instanceof Node) || !dropTarget?.contains(event.relatedTarget))
            clearDrop()
        },
        opts,
      )
      sidebar.addEventListener(
        "drop",
        (event) => {
          const destination = dropDestination(event)
          if (!dragSource || !destination) return
          event.preventDefault()
          const source = dragSource
          const { key, position } = destination
          const next = reordered(source, key, position)
          endDrag()
          if (next && !busy() && !props.blocked() && moveInSidebar(source, key, position))
            void save(next)
        },
        opts,
      )
      sidebar.addEventListener("dragend", endDrag, opts)
    }
    sync()
  }

  function endDrag() {
    dragSource = undefined
    setDragging(false)
    clearDrop()
  }

  function dropDestination(
    event: DragEvent,
  ): { row: HTMLElement; key?: string; position: DropPosition } | undefined {
    const root =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>("[data-docs-root-drop]")
        : null
    if (root) return { row: root, position: "before" }
    const row = eventRow(event)
    const key = row && editableRows.get(row)?.key
    if (row && key) return { row, key, position: dropPosition(event, row, key) }
  }

  function eventRow(event: DragEvent) {
    return event.target instanceof Element
      ? event.target.closest<HTMLElement>("[data-docs-sidebar-drag]")
      : null
  }

  function clearDrop() {
    insertion.removeAttribute("data-visible")
    dropTarget = undefined
  }

  function pointInsertion(row: HTMLElement, position: DropPosition) {
    const bounds = row.getBoundingClientRect()
    const indent = position === "inside" ? 18 : 5
    const left = getComputedStyle(row).direction === "rtl" ? 5 : indent
    const item = navItem(row)
    const list = position === "inside" && item ? childNavigationList(item) : undefined
    const top =
      position === "before"
        ? bounds.top
        : position === "after"
          ? (item?.getBoundingClientRect().bottom ?? bounds.bottom)
          : list?.getClientRects().length
            ? list.getBoundingClientRect().bottom
            : bounds.bottom
    insertion.style.cssText = `left:${bounds.left + left}px;top:${top}px;width:${bounds.width - indent - 5}px`
    if (!insertion.isConnected) document.body.append(insertion)
    insertion.dataset.visible = ""
    dropTarget = row
  }

  function navItem(row: HTMLElement | undefined) {
    return row?.closest<HTMLElement>("li")
  }

  function childNavigationList(item: HTMLElement) {
    return [...item.querySelectorAll<HTMLElement>("ul[data-docs-navigation-list]")].find(
      (list) => list.closest("li") === item,
    )
  }

  function moveTargets(source: string, target: string | undefined, position: DropPosition) {
    return props.mounts.flatMap((mount) => {
      const sidebar = mount.parentElement
      if (!sidebar) return []
      let from: HTMLElement | null | undefined
      let to: HTMLElement | null | undefined
      for (const [row, entry] of editableRows) {
        if (!sidebar.contains(row)) continue
        if (entry.key === source) from ??= navItem(row)
        if (entry.key === target) to ??= navItem(row)
      }
      if (!target) {
        const list = sidebar.querySelector<HTMLElement>("ul[data-docs-navigation-list]")
        return from && list && !from.contains(list) ? [{ sidebar, from, list, before: null }] : []
      }
      if (
        !from ||
        !to ||
        from === to ||
        from.contains(to) ||
        !from.parentElement ||
        !to.parentElement
      )
        return []
      const list = position === "inside" ? childNavigationList(to) : to.parentElement
      if (!list) return []
      return [
        {
          sidebar,
          from,
          list,
          before: position === "inside" ? null : position === "before" ? to : to.nextSibling,
        },
      ]
    })
  }

  function moveInSidebar(source: string, target: string | undefined, position: DropPosition) {
    const targets = moveTargets(source, target, position)
    const animate = matchMedia(
      "(prefers-reduced-motion: no-preference) and (forced-colors: none)",
    ).matches
    for (const { sidebar, from, list, before } of targets) {
      const visited = new Map<HTMLElement, DOMRect>()
      if (animate)
        for (const element of editableRows.keys()) {
          if (!sidebar.contains(element) || !element.getClientRects().length) continue
          visited.set(element, element.getBoundingClientRect())
        }
      const parent = from.parentNode!
      const next = from.nextSibling
      undoMoves.push(() => {
        if (parent.isConnected && from.isConnected)
          parent.insertBefore(from, next?.parentNode === parent ? next : null)
      })
      list.insertBefore(from, before)
      for (const [element, previous] of visited) {
        if (!element.getClientRects().length) continue
        const current = element.getBoundingClientRect()
        const x = previous.left - current.left
        const y = previous.top - current.top
        if (Math.abs(x) > 0.5 || Math.abs(y) > 0.5)
          element.animate([{ translate: `${x}px ${y}px` }, { translate: "0 0" }], {
            duration: 180,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          })
      }
    }
    return targets.length > 0
  }

  function restoreMoves() {
    while (undoMoves.length) undoMoves.pop()?.()
  }

  function dropPosition(event: DragEvent, row: HTMLElement, key: string): DropPosition {
    const bounds = row.getBoundingClientRect()
    const offset = (event.clientY - bounds.top) / bounds.height
    if (!byKey().get(key)?.document && offset >= 0.25 && offset < 0.75) return "inside"
    return offset < 0.5 ? "before" : "after"
  }

  function reordered(source: string, target: string | undefined, position: DropPosition) {
    const tree = rows()
    const index = tree.findIndex(({ key }) => key === source)
    const destination = tree.findIndex(({ key }) => key === target)
    if (
      index < 0 ||
      (target && destination < 0) ||
      (destination >= index && destination < subtreeEnd(tree, index))
    )
      return
    const depth = target ? tree[destination]!.depth + (position === "inside" ? 1 : 0) : 0
    const offset = !target
      ? tree.length
      : position === "before"
        ? destination
        : subtreeEnd(tree, destination)
    const end = subtreeEnd(tree, index)
    const delta = depth - tree[index]!.depth
    const block = tree.slice(index, end).map((row) => ({ ...row, depth: row.depth + delta }))
    const remaining = [...tree.slice(0, index), ...tree.slice(end)]
    const next = remaining.toSpliced(offset > index ? offset - (end - index) : offset, 0, ...block)
    const parents: Row[] = []
    for (const row of next) {
      if (
        row.depth > 6 ||
        (row.depth && (!parents[row.depth - 1] || parents[row.depth - 1]?.document))
      )
        return
      parents.length = row.depth
      parents.push(row)
    }
    if (!next.every((row, i) => row.key === tree[i]?.key && row.depth === tree[i]?.depth))
      return next
  }

  window.addEventListener(
    "docs:before-page-change",
    (event) => {
      if (!dirty()) return
      event.preventDefault()
    },
    { signal: lifetime.signal },
  )
  window.addEventListener(
    "beforeunload",
    (event) => {
      if (dirty()) event.preventDefault()
    },
    { signal: lifetime.signal },
  )

  function openMove(key: string, anchor: HTMLElement) {
    setGroup(undefined)
    setSearch("")
    setMoving({ key, anchor })
  }

  const destinations = createMemo(() => {
    const tree = rows()
    const index = tree.findIndex(({ key }) => key === moving()?.key)
    if (index === -1) return []
    const end = subtreeEnd(tree, index)
    const query = search().trim().toLowerCase()
    return tree.filter(
      (row, i) =>
        !row.document && (i < index || i >= end) && row.title.toLowerCase().includes(query),
    )
  })

  function editGroup(draft: GroupDraft) {
    setMoving(undefined)
    setName(draft.key ? (rows().find((row) => row.key === draft.key)?.title ?? "") : "")
    setGroup(draft)
  }

  function applyGroup() {
    const draft = group()
    const title = name().trim()
    if (!draft || !title || busy() || props.blocked()) return
    const tree = rows()
    const index = draft.parent ? tree.findIndex((row) => row.key === draft.parent) : -1
    const next = draft.key
      ? tree.map((row) => (row.key === draft.key ? { ...row, title } : row))
      : tree.toSpliced(index === -1 ? tree.length : subtreeEnd(tree, index), 0, {
          key: "group-" + crypto.randomUUID(),
          title,
          depth: index === -1 ? 0 : tree[index]!.depth + 1,
        })
    setGroup(undefined)
    void save(next, { reload: true })
  }

  function ungroup(key: string) {
    if (busy() || props.blocked()) return
    const tree = rows()
    const index = tree.findIndex((row) => row.key === key)
    if (index === -1) return
    const end = subtreeEnd(tree, index)
    void save(
      [
        ...tree.slice(0, index),
        ...tree.slice(index + 1, end).map((row) => ({ ...row, depth: row.depth - 1 })),
        ...tree.slice(end),
      ],
      { reload: true },
    )
  }

  function moveRow(key: string, target: string | undefined, position: DropPosition) {
    if (busy() || props.blocked()) return
    const next = reordered(key, target, position)
    setMoving(undefined)
    if (next) void save(next, { reload: !moveInSidebar(key, target, position) })
  }

  function sibling(key: string, direction: "earlier" | "later") {
    const tree = rows()
    const index = tree.findIndex((row) => row.key === key)
    const depth = tree[index]?.depth
    if (depth === undefined) return
    if (direction === "later") {
      const next = tree[subtreeEnd(tree, index)]
      if (next?.depth === depth) return next.key
    } else {
      for (let previous = index - 1; previous >= 0; previous--) {
        const row = tree[previous]!
        if (row.depth <= depth) return row.depth === depth ? row.key : undefined
      }
    }
  }

  function announceSaved(undo: () => void) {
    toast(text("Navigation updated", "导航已更新"), {
      action: { label: text("Undo", "撤销"), onAction: undo },
    })
  }

  async function save(
    next: Row[],
    { reload, reverse, undone }: { reload?: boolean; reverse?: () => void; undone?: boolean } = {},
  ) {
    const state = original()
    if (!state || busy() || props.blocked() || JSON.stringify(next) === JSON.stringify(state.rows))
      return
    setBusy(true)
    props.setWriting(true)
    const restore = undoMoves.splice(0)
    if (!reverse) setRows(next)
    toast.dismiss()
    try {
      const updated = await props.request<Sidebar>("sidebar-organize", {
        revision: state.revision,
        rows: next,
      })
      if (!live) return
      reverse?.()
      setOriginal(updated)
      setRows(updated.rows)
      if (reload) {
        try {
          if (!undone)
            sessionStorage.setItem(
              navigationUndoKey,
              JSON.stringify({ revision: updated.revision, rows: state.rows }),
            )
        } catch {}
        props.refresh(location.pathname)
      } else if (undone) toast(text("Navigation change undone", "已撤销导航修改"))
      else
        announceSaved(
          () =>
            void save(state.rows, {
              undone: true,
              reverse() {
                for (const restoreRow of restore.toReversed()) restoreRow()
              },
            }),
        )
    } catch (cause) {
      if (!live) return
      for (const restoreRow of restore.toReversed()) restoreRow()
      setRows(state.rows)
      toast(text("Could not update navigation", "无法更新导航"), {
        description: cause instanceof Error ? cause.message : String(cause),
      })
    } finally {
      if (live) {
        setBusy(false)
        props.setWriting(false)
      }
    }
  }

  function GroupName() {
    return (
      <form
        class="docs-dev-organizer-group"
        onSubmit={(event) => {
          event.preventDefault()
          applyGroup()
        }}
      >
        <Input
          aria-label={text("Group name", "分组名称")}
          placeholder={text("Group name", "分组名称")}
          value={name()}
          maxlength={100}
          onValueChange={setName}
          onKeyDown={(event) => {
            if (!group()?.anchor && event.key === "Escape" && !event.isComposing) {
              event.stopPropagation()
              setGroup(undefined)
            }
          }}
          ref={(element) =>
            queueMicrotask(() => {
              if (element.isConnected && element.getClientRects().length) {
                element.focus()
                element.select()
              }
            })
          }
        />
        <Button type="submit" disabled={!name().trim()}>
          {text("Apply", "应用")}
        </Button>
        <Button
          type="button"
          aria-label={text("Cancel group edit", "取消编辑分组")}
          onClick={() => setGroup(undefined)}
        >
          ×
        </Button>
      </form>
    )
  }

  return (
    <Show when={original()}>
      <Portal mount={document.body}>
        <ToastRegion toaster={toast} class="docs-dev-navigation-toasts">
          {() => (
            <Toast class="docs-control-menu docs-control-menu--panel docs-dev-navigation-toast">
              <div>
                <ToastTitle />
                <ToastDescription />
              </div>
              <ToastAction />
            </Toast>
          )}
        </ToastRegion>
      </Portal>
      <Popover
        open={!!group()?.anchor}
        onOpenChange={(open) => {
          if (!open) setGroup(undefined)
        }}
      >
        <PopoverContent
          anchor={group()?.anchor}
          align="end"
          sideOffset={4}
          aria-label={
            group()?.key ? text("Rename group", "重命名分组") : text("New group", "新建分组")
          }
          class="docs-dev-organizer docs-dev-organizer-new-group docs-control-menu docs-control-menu--panel"
        >
          <GroupName />
        </PopoverContent>
      </Popover>
      <For each={groupControls()}>
        {(group) => (
          <Portal mount={group.mount}>
            <Button
              class="docs-dev-sidebar-group-action docs-dev-sidebar-group-add"
              aria-label={text(`New page in ${group.title}`, `在「${group.title}」中新建页面`)}
              title={text(`New page in ${group.title}`, `在「${group.title}」中新建页面`)}
              disabled={busy() || props.blocked()}
              onClick={(event) => props.createPage(group.key, event.currentTarget)}
            >
              <span aria-hidden="true">+</span>
            </Button>
            <MenuTrigger
              class="docs-dev-sidebar-group-action"
              controller={groupMenu}
              payload={group}
              ref={(element) => {
                group.trigger = element
              }}
              aria-label={text(`Actions for ${group.title}`, `「${group.title}」的操作`)}
            >
              ···
            </MenuTrigger>
          </Portal>
        )}
      </For>
      <Menu controller={groupMenu}>
        <MenuContent
          align="end"
          sideOffset={4}
          class="docs-control-menu docs-control-menu--actions docs-dev-sidebar-menu"
        >
          <MenuItem
            value="subgroup"
            onSelect={() => {
              const control = groupMenu.getPayload()
              if (control?.trigger) editGroup({ parent: control.key, anchor: control.trigger })
            }}
          >
            {text("New subgroup", "新建子分组")}
          </MenuItem>
          <MenuItem
            value="new-group"
            onSelect={() => {
              const anchor = groupMenu.getPayload()?.trigger
              if (anchor) editGroup({ anchor })
            }}
          >
            {text("New group at top level", "新建顶层分组")}
          </MenuItem>
          <MenuItem
            value="rename"
            onSelect={() => {
              const control = groupMenu.getPayload()
              if (control?.trigger) editGroup({ key: control.key, anchor: control.trigger })
            }}
          >
            {text("Rename group", "重命名分组")}
          </MenuItem>
          <MenuItem
            value="move"
            onSelect={() => {
              const group = groupMenu.getPayload()
              if (group?.trigger) openMove(group.key, group.trigger)
            }}
          >
            {text("Move", "移动")}
          </MenuItem>
          <MenuItem
            value="ungroup"
            onSelect={() => {
              const key = groupMenu.getPayload()?.key
              if (key) ungroup(key)
            }}
          >
            {text("Ungroup", "取消分组")}
          </MenuItem>
        </MenuContent>
      </Menu>
      <Popover
        open={!!moving()}
        onOpenChange={(open) => {
          if (!open) setMoving(undefined)
        }}
      >
        <PopoverContent
          anchor={moving()?.anchor}
          aria-label={text("Move to group", "移至分组")}
          align="end"
          sideOffset={4}
          class="docs-dev-organizer docs-dev-navigation-destination docs-control-menu docs-control-menu--panel"
        >
          <Show when={moving()?.key}>
            {(key) => (
              <>
                <header>
                  <strong>{text("Move to group", "移至分组")}</strong>
                  <Button
                    aria-label={text("Cancel move", "取消移动")}
                    onClick={() => setMoving(undefined)}
                  >
                    ×
                  </Button>
                </header>
                <Input
                  aria-label={text("Search groups", "搜索分组")}
                  placeholder={text("Search groups…", "搜索分组…")}
                  value={search()}
                  onValueChange={setSearch}
                  ref={(element) =>
                    queueMicrotask(() => {
                      if (element.isConnected && element.getClientRects().length) element.focus()
                    })
                  }
                />
                <ul aria-label={text("Destination groups", "目标分组")}>
                  <Show when={!search().trim()}>
                    <For each={["earlier", "later"] as const}>
                      {(direction) => (
                        <Show when={sibling(key(), direction)}>
                          {(target) => (
                            <li>
                              <Button
                                data-docs-popup-option=""
                                onClick={() =>
                                  moveRow(
                                    key(),
                                    target(),
                                    direction === "earlier" ? "before" : "after",
                                  )
                                }
                              >
                                {direction === "earlier"
                                  ? text("Move up", "上移")
                                  : text("Move down", "下移")}
                              </Button>
                            </li>
                          )}
                        </Show>
                      )}
                    </For>
                    <li>
                      <Button
                        data-docs-popup-option=""
                        onClick={() => moveRow(key(), undefined, "before")}
                      >
                        {text("Top level", "顶层")}
                      </Button>
                    </li>
                  </Show>
                  <For each={destinations()}>
                    {(destination) => (
                      <li
                        style={{
                          "--docs-nav-depth": String(search().trim() ? 0 : destination.depth),
                        }}
                      >
                        <Button
                          data-docs-popup-option=""
                          onClick={() => moveRow(key(), destination.key, "inside")}
                        >
                          {destination.title}
                        </Button>
                      </li>
                    )}
                  </For>
                  <Show when={search().trim() && !destinations().length}>
                    <li>{text("No matching groups", "没有匹配的分组")}</li>
                  </Show>
                </ul>
              </>
            )}
          </Show>
        </PopoverContent>
      </Popover>
      <For each={props.mounts}>
        {(mount) => (
          <Portal mount={mount}>
            <section
              class="docs-dev-organizer"
              aria-label={text("Navigation", "导航")}
              aria-busy={busy() ? "true" : undefined}
            >
              <Show when={dragging()}>
                <div
                  data-docs-root-drop=""
                  class="docs-dev-navigation-root-drop"
                  aria-hidden="true"
                />
              </Show>
            </section>
          </Portal>
        )}
      </For>
    </Show>
  )
}
