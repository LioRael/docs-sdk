import { Portal } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import { Field, FieldLabel } from "@ui-sdk/solid/field"
import { Input } from "@ui-sdk/solid/input"
import {
  createMenuController,
  Menu,
  MenuContent,
  MenuItem,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from "@ui-sdk/solid/menu"
import { Popover, PopoverContent, PopoverTitle } from "@ui-sdk/solid/popover"
import { createEffect, createSignal, For, onCleanup, Show, untrack } from "solid-js"
import type { ChromeItem, ChromeRegion, SiteThemeChrome } from "@docs-sdk-dev/core/theme"
import { Select } from "./control-select.ts"

type Regions = NonNullable<SiteThemeChrome["regions"]>
type Layout = {
  revision: string
  regions: Regions
  dimensions: string[]
  views: string[]
}
type Source = { region: ChromeRegion; index: number } | { item: ChromeItem }
type RegionSource = Extract<Source, { region: ChromeRegion }>
type ItemControl = {
  source: RegionSource
  item: ChromeItem
  mount: HTMLElement
  anchor: HTMLElement
}
type Destination = { region: ChromeRegion; index?: number; anchor: HTMLElement }

const names = {
  brand: "Brand",
  primary: "Primary navigation",
  actions: "Header tools",
  before: "Above sidebar navigation",
  after: "Below sidebar navigation",
  article: "Article header",
  outline: "Above table of contents",
  outlineActions: "TOC Actions",
} satisfies Record<ChromeRegion, string>
const regionOptions = (Object.keys(names) as ChromeRegion[]).map((value) => ({
  value,
  label: names[value],
}))
const preferencePopup = { class: "docs-control-menu" }
const defaultOutline: ChromeItem[] = [
  { action: "markdown" },
  { action: "edit" },
  { action: "back-to-top" },
]
const actionNames = {
  search: "Search",
  repository: "Repository link",
  quickstart: "Quickstart link",
  markdown: "Open as Markdown",
  edit: "Edit page link",
  "back-to-top": "Back to top",
  copy: "Copy page",
  chatgpt: "Open in ChatGPT",
  claude: "Open in Claude",
}
type Action = keyof typeof actionNames

function itemName(item: ChromeItem, translate: (name: string) => string) {
  if ("action" in item)
    return Object.hasOwn(actionNames, item.action)
      ? translate(actionNames[item.action as Action])
      : item.action
  if ("label" in item && item.label) return item.label
  if ("dimension" in item) return item.dimension
  if ("view" in item) return item.view
  if ("component" in item) return item.component
  return item.href
}

function supported(region: ChromeRegion, item: ChromeItem) {
  if ("view" in item && item.presentation === "brand") return false
  if (!("action" in item)) return region !== "outlineActions" || "href" in item
  const pageAction =
    Object.hasOwn(actionNames, item.action) &&
    item.action !== "search" &&
    item.action !== "repository" &&
    item.action !== "quickstart"
  return pageAction === (region === "outlineActions")
}

const rowRegions: readonly ChromeRegion[] = [
  "before",
  "after",
  "article",
  "outline",
  "outlineActions",
]

export function LayoutEditor(props: {
  studio?: boolean
  text(english: string, chinese?: string): string
  request: <T>(operation: string, payload: unknown) => Promise<T>
  refresh(): void
}) {
  const addTo = (target: ChromeRegion) =>
    props.text("Add to " + names[target], "添加到" + props.text(names[target]))
  const actionsFor = (item: ChromeItem) => {
    const name = itemName(item, props.text)
    return props.text("Actions for " + name, "「" + name + "」的操作")
  }
  const [layout, setLayout] = createSignal<Layout>()
  const [region, setRegion] = createSignal<ChromeRegion>("actions")
  const [anchor, setAnchor] = createSignal<HTMLElement>()
  const [editing, setEditing] = createSignal<ItemControl>()
  const [placements, setPlacements] = createSignal<typeof regionOptions>([])
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal("")
  const [kind, setKind] = createSignal("link")
  const [choice, setChoice] = createSignal("")
  const [presentation, setPresentation] = createSignal("picker")
  const [label, setLabel] = createSignal("")
  const [href, setHref] = createSignal("")
  const [mounts, setMounts] = createSignal<{ region: ChromeRegion; node: HTMLElement }[]>([])
  const [itemControls, setItemControls] = createSignal<ItemControl[]>([])
  const [menuControl, setMenuControl] = createSignal<ItemControl>()
  const itemMenu = createMenuController<ItemControl>()
  let live = true
  const lifetime = new AbortController()
  const { signal } = lifetime
  let articleLayout: ResizeObserver | undefined
  const targets = new Map<HTMLElement, Destination>()
  const sources = new Map<HTMLElement, Source>()
  const draggable = new Map<HTMLElement, string | null>()
  const wrapped = new Map<HTMLElement, HTMLElement>()
  const controlByItem = new Map<HTMLElement, ItemControl>()
  const marker = document.createElement("span")
  marker.className = "docs-dev-navigation-insertion"
  marker.setAttribute("aria-hidden", "true")
  document.body.append(marker)
  let drag: Source | undefined

  onCleanup(() => {
    live = false
    lifetime.abort()
    articleLayout?.disconnect()
    clearDrag()
    marker.remove()
    for (const [node, before] of draggable) {
      if (before === null) node.removeAttribute("draggable")
      else node.setAttribute("draggable", before)
      node.removeAttribute("data-docs-layout-drag")
    }
    for (const { mount } of itemControls()) mount.remove()
    for (const [node, wrapper] of wrapped) {
      wrapper.before(node)
      wrapper.remove()
    }
    for (const { node } of mounts()) node.remove()
  })

  function items(name: ChromeRegion, regions = layout()?.regions): readonly ChromeItem[] {
    return regions?.[name] ?? (name === "outlineActions" ? defaultOutline : [])
  }

  function selectRegion(name: ChromeRegion) {
    setEditing(undefined)
    setRegion(name)
    setKind("link")
    setChoice("")
    setPresentation("picker")
    setLabel("")
    setHref("")
    setError("")
  }

  function changePlacement(value: string | null) {
    if (!value || !Object.hasOwn(names, value)) return
    setRegion(value as ChromeRegion)
    setError("")
    // Keep typed links and selector options when only their placement changes.
    if (!kinds().some((item) => item.value === kind())) {
      setKind("link")
      setChoice("")
    } else if (kind() === "action" && !allowedActions().some((item) => item === choice())) {
      setChoice("")
    }
  }

  function open(name: ChromeRegion, trigger: HTMLElement) {
    setPlacements(
      name === "actions"
        ? regionOptions.filter(
            ({ value }) =>
              props.studio ||
              value === name ||
              !mounts().some(
                ({ region, node }) => region === value && node.getClientRects().length,
              ),
          )
        : [],
    )
    selectRegion(name)
    setAnchor(trigger)
  }

  function cancel() {
    const trigger = anchor()
    setAnchor(undefined)
    trigger?.focus({ preventScroll: true })
  }

  function editName(item: ChromeItem) {
    if ("href" in item) return props.text("Edit link", "编辑链接")
    if ("view" in item) return props.text("Edit navigation view", "编辑导航视图")
    return props.text("Edit dimension selector", "编辑维度选择器")
  }
  function editItem(control: ItemControl) {
    const { item, source, mount } = control
    if (!("href" in item || "dimension" in item || "view" in item)) return
    setPlacements([])
    selectRegion(source.region)
    setEditing(control)
    setLabel(item.label ?? "")
    if ("href" in item) setHref(item.href)
    else {
      setKind("dimension" in item ? "dimension" : "view")
      setChoice("dimension" in item ? item.dimension : item.view)
      setPresentation(item.presentation ?? "default")
    }
    setAnchor(mount.querySelector("button") ?? control.anchor)
  }
  // Keep the same link, icon and destination while typing its new label.
  createEffect(
    () => ({ control: anchor() && editing(), value: label() }),
    ({ control, value }) => {
      if (!control || !("href" in control.item)) return
      const original = control.item.label
      const link = control.mount.parentElement?.querySelector("a")
      const node =
        link &&
        Array.from(link.childNodes).find(
          (child) => child.nodeType === Node.TEXT_NODE && child.textContent === original,
        )
      if (!node || !value.trim()) return
      node.textContent = value
      return () => {
        node.textContent = original
      }
    },
  )

  async function save(changes: Regions, destination?: Destination) {
    const current = layout()
    if (!current || busy()) return
    if (!window.dispatchEvent(new Event("docs:before-layout-write", { cancelable: true }))) {
      if (destination && !anchor()) open(destination.region, destination.anchor)
      setError(
        props.text(
          "Save or discard the current page draft before changing its layout.",
          "请先保存或放弃当前正文修改，再调整布局。",
        ),
      )
      return
    }
    setError("")
    setBusy(true)
    window.dispatchEvent(new CustomEvent("docs:layout-writing", { detail: true }))
    try {
      await props.request("chrome-layout", { revision: current.revision, changes })
      if (live) props.refresh()
    } catch (cause) {
      if (!live) return
      if (destination && !anchor()) open(destination.region, destination.anchor)
      setError(cause instanceof Error ? cause.message : String(cause))
      setBusy(false)
    } finally {
      window.dispatchEvent(new CustomEvent("docs:layout-writing", { detail: false }))
    }
  }

  function sourceItem(source: Source) {
    return "item" in source ? source.item : items(source.region)[source.index]
  }

  function move(source: Source, destination: Destination) {
    const item = sourceItem(source)
    if (!item || !supported(destination.region, item)) return
    let index = destination.index ?? items(destination.region).length
    const changes: Regions = {}
    if ("region" in source) {
      const from = [...items(source.region)]
      from.splice(source.index, 1)
      changes[source.region] = from
      if (source.region === destination.region && source.index < index) index--
    }
    const to = [...(changes[destination.region] ?? items(destination.region))]
    const first = to[0]
    if (first && "view" in first && first.presentation === "brand") index = Math.max(1, index)
    if ("region" in source && source.region === destination.region && source.index === index) return
    to.splice(index, 0, item)
    changes[destination.region] = to
    void save(changes, destination)
  }

  function makeDraggable(node: HTMLElement, source: Source) {
    draggable.set(node, node.getAttribute("draggable"))
    node.draggable = true
    node.dataset.docsLayoutDrag = ""
    sources.set(node, source)
  }

  function bindRegions(regions: Regions) {
    const controls: { region: ChromeRegion; node: HTMLElement }[] = []
    const rows: ItemControl[] = []

    function append(
      region: ChromeRegion,
      parent: HTMLElement,
      before?: Element | null,
      headerTools = false,
    ) {
      const node = document.createElement("span")
      node.className = "docs-dev-layout-mount"
      node.dataset.docsEditorLayoutControl = ""
      node.dataset.layoutRegion = region
      if (headerTools) node.dataset.headerTools = ""
      const row = rowRegions.includes(region)
      if (row) node.dataset.row = ""
      if (!headerTools && parent.childElementCount) {
        const style = getComputedStyle(parent)
        const gap = row ? style.rowGap : style.columnGap
        if (gap.endsWith("px")) node.style.setProperty("--docs-dev-layout-parent-gap", gap)
      }
      node.contentEditable = "false"
      parent.insertBefore(node, before ?? null)
      const article = region === "article" && parent.closest("[data-docs-editor-surface]")
      if (article) {
        articleLayout ??= new ResizeObserver(() =>
          article.dispatchEvent(new Event("docs:editor-layout-change")),
        )
        articleLayout.observe(node)
      }
      targets.set(node, { region, anchor: node })
      controls.push({ region, node })
      return node
    }

    function register(node: HTMLElement, source: RegionSource, anchor: HTMLElement) {
      const item = items(source.region, regions)[source.index]
      if (!item || node.hidden || ("view" in item && item.presentation === "brand")) return
      let surface = node
      if (source.region === "outlineActions" || node.matches("a, button")) {
        surface = document.createElement("div")
        surface.className = "docs-dev-layout-row"
        node.before(surface)
        surface.append(node)
        wrapped.set(node, surface)
      }
      const mount = document.createElement("span")
      mount.className = "docs-dev-layout-item-tools"
      mount.contentEditable = "false"
      const control = { source, item, mount, anchor }
      surface.append(mount)
      controlByItem.set(surface, control)
      makeDraggable(surface, source)
      targets.set(surface, { ...source, anchor })
      rows.push(control)
    }

    const header = document.querySelector<HTMLElement>(".bar")
    const sidebarHeader =
      header &&
      document.querySelector(".ui-sidebar-rail") &&
      document.documentElement.matches(
        '[data-docs-islands-site]:not([data-docs-header="top"], [data-docs-skin="fumadocs"])',
      )
    const headerTools = header
      ? sidebarHeader
        ? append("actions", header, null, true)
        : append("actions", header.querySelector<HTMLElement>(".ui-header-actions") ?? header)
      : undefined
    if (props.studio && headerTools && header?.getClientRects().length)
      headerTools.dataset.layoutPicker = ""
    for (const region of Object.keys(names) as ChromeRegion[]) {
      if (region === "outlineActions") continue
      const selector = `.docs-composition[data-region="${region}"]`
      const composed = [...document.querySelectorAll<HTMLElement>(selector)]
      for (const surface of composed) {
        const children = [...surface.children].filter(
          (node): node is HTMLElement => node instanceof HTMLElement,
        )
        const anchor = (region === "actions" && headerTools) || append(region, surface)
        const offset = Math.max(0, items(region, regions).length - children.length)
        children.forEach((node, index) => register(node, { region, index: index + offset }, anchor))
      }
      if (composed.length) continue

      const sidebars = document.querySelectorAll<HTMLElement>(".sidebar .nav-desktop")
      if (region === "before" || region === "after") {
        for (const sidebar of sidebars)
          append(region, sidebar, region === "before" ? sidebar.firstElementChild : null)
        const mobile = document.querySelector<HTMLElement>(
          region === "before" ? ".docs-mobile-switchers" : ".nav-mobile .drawer-content",
        )
        if (mobile) append(region, mobile)
      } else if (region === "article") {
        const title = document.querySelector<HTMLElement>("#main .article-title")
        if (title?.parentElement) append(region, title.parentElement, title.nextElementSibling)
      } else if (region === "outline") {
        for (const outline of document.querySelectorAll<HTMLElement>(
          ".outline[data-slot=docs-outline]",
        ))
          append(region, outline, outline.firstElementChild)
      } else if (region === "primary") {
        const navigation = header?.querySelector<HTMLElement>("[data-docs-nav=primary]")
        if (navigation?.matches(".docs-product-sections")) {
          // A single unlabelled tabs view can render as product sections
          // instead of a composition. Keep its controls in the same grid row.
          const anchor = append(region, navigation)
          const item = regions.primary?.[0]
          if (
            regions.primary?.length === 1 &&
            item &&
            "view" in item &&
            item.presentation === "tabs" &&
            !item.label &&
            !item.when
          )
            register(navigation, { region, index: 0 }, anchor)
        } else if (navigation?.parentElement)
          append(region, navigation.parentElement, navigation.nextElementSibling)
      }
    }

    for (const outline of document.querySelectorAll<HTMLElement>(
      ".outline[data-slot=docs-outline], .islands-compact-outline > nav",
    )) {
      const actions = outline.querySelector<HTMLElement>(".outline-actions")
      const anchor = append("outlineActions", actions ?? outline)
      if (!actions) continue
      if (regions.outlineActions) {
        for (const node of actions.querySelectorAll<HTMLElement>("[data-docs-chrome-index]"))
          register(
            node,
            { region: "outlineActions", index: Number(node.dataset.docsChromeIndex) },
            anchor,
          )
      } else {
        for (const [index, selector] of [
          "[data-docs-open-markdown]",
          ".edit",
          "[data-docs-scroll-top-action]",
        ].entries()) {
          const row = actions.querySelector<HTMLElement>(selector)
          if (row) register(row, { region: "outlineActions", index }, anchor)
        }
      }
    }
    for (const [action, selector] of [
      ["search", ".bar [data-docs-search]:not([data-docs-search-delegated])"],
      ["repository", ".bar .ui-repository"],
      ["quickstart", ".bar .ui-quickstart"],
    ] as const) {
      for (const node of document.querySelectorAll<HTMLElement>(selector)) {
        if (!node.closest(".docs-composition")) makeDraggable(node, { item: { action } })
      }
    }
    setMounts(controls)
    setItemControls(rows)
    if (props.studio)
      requestAnimationFrame(() => {
        if (live) window.dispatchEvent(new Event("docs:layout-ready"))
      })
  }

  function dropTarget(event: DragEvent) {
    if (!drag || busy() || !(event.target instanceof Element)) return
    let element: Element | null = event.target
    while (element && !(element instanceof HTMLElement && targets.has(element)))
      element = element.parentElement
    if (!(element instanceof HTMLElement)) return
    const target = targets.get(element)!
    const item = sourceItem(drag)
    if (!item || !supported(target.region, item)) return
    const rect = element.getBoundingClientRect()
    const vertical = rowRegions.includes(target.region)
    const before =
      target.index === undefined ||
      (vertical
        ? event.clientY < rect.y + rect.height / 2
        : event.clientX < rect.x + rect.width / 2)
    const index = target.index === undefined ? undefined : target.index + (before ? 0 : 1)
    return { target: { ...target, index }, rect, vertical, before }
  }
  function clearDrag() {
    drag = undefined
    delete marker.dataset.visible
    for (const { node } of mounts()) delete node.dataset.dragging
  }
  document.addEventListener(
    "dragstart",
    (event) => {
      if (busy() || !(event.target instanceof Element) || !event.dataTransfer) return
      const node = event.target.closest<HTMLElement>("[data-docs-layout-drag]")
      if (!node) return
      drag = sources.get(node)
      if (!drag) return
      event.dataTransfer.setData("application/x-docs-layout", "item")
      event.dataTransfer.effectAllowed = "move"
      const item = sourceItem(drag)
      for (const { region, node } of mounts())
        if (item && supported(region, item)) node.dataset.dragging = ""
    },
    { signal },
  )
  document.addEventListener(
    "dragover",
    (event) => {
      const drop = dropTarget(event)
      if (!drop) {
        delete marker.dataset.visible
        return
      }
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move"
      const { rect, vertical, before } = drop
      Object.assign(marker.style, {
        left: `${vertical || before ? rect.left : rect.right}px`,
        top: `${!vertical || before ? rect.top : rect.bottom}px`,
        width: `${vertical ? rect.width : 2}px`,
        height: `${vertical ? 2 : rect.height}px`,
      })
      marker.toggleAttribute("data-inline-axis", !vertical)
      marker.dataset.visible = ""
    },
    { signal },
  )
  document.addEventListener(
    "drop",
    (event) => {
      const drop = dropTarget(event)
      const source = drag
      clearDrag()
      if (!drop || !source) return
      event.preventDefault()
      move(source, drop.target)
    },
    { signal },
  )
  document.addEventListener("dragend", clearDrag, { signal })

  function openItemMenu(event: MouseEvent | KeyboardEvent) {
    if (busy() || event.defaultPrevented || !(event.target instanceof Element)) return
    if (
      event instanceof KeyboardEvent &&
      event.key !== "ContextMenu" &&
      !(event.shiftKey && event.key === "F10")
    )
      return
    const row = event.target.closest<HTMLElement>("[data-docs-layout-drag]")
    const control = row && controlByItem.get(row)
    if (!row || !control) return
    event.preventDefault()
    void itemMenu.open({
      payload: control,
      anchor:
        event instanceof MouseEvent && (event.clientX || event.clientY)
          ? { x: event.clientX, y: event.clientY }
          : row,
      event,
      focus: "first",
    })
  }
  document.addEventListener("contextmenu", openItemMenu, { signal })
  document.addEventListener("keydown", openItemMenu, { signal })

  void untrack(() =>
    props.request<Layout | { unavailable: string }>("chrome-layout", { probe: true }),
  ).then(
    (data) => {
      if (!live || "unavailable" in data) return
      setLayout(data)
      bindRegions(data.regions)
    },
    (cause: unknown) => {
      if (live) setError(cause instanceof Error ? cause.message : String(cause))
    },
  )

  const allowedActions = () => {
    const used = new Set(
      [...Object.values(layout()?.regions ?? {}).flat(), ...items(region())].flatMap((item) =>
        "action" in item ? [item.action] : [],
      ),
    )
    return (Object.keys(actionNames) as Action[]).filter(
      (action) => supported(region(), { action }) && !used.has(action),
    )
  }
  const kinds = () => [
    { value: "link", label: props.text("Link", "链接") },
    ...(region() === "outlineActions"
      ? []
      : [
          ...(layout()?.dimensions.length
            ? [{ value: "dimension", label: props.text("Dimension selector", "维度选择器") }]
            : []),
          ...(layout()?.views.length
            ? [{ value: "view", label: props.text("Navigation view", "导航视图") }]
            : []),
        ]),
    ...(allowedActions().length
      ? [{ value: "action", label: props.text("Built-in action", "内置操作") }]
      : []),
  ]
  function choiceLabel() {
    if (!props.studio) return props.text("Available items", "可选项目")
    if (kind() === "view") return props.text("View", "视图")
    if (kind() === "dimension") return props.text("Dimension", "维度")
    return props.text("Action", "操作")
  }
  const choices = () =>
    kind() === "action"
      ? allowedActions().map((action) => ({
          value: action,
          label: props.text(actionNames[action]),
        }))
      : ((kind() === "dimension" ? layout()?.dimensions : layout()?.views) ?? []).map((value) => ({
          value,
          label: value,
        }))
  const presentations = () => [
    ...(editing() ? [{ value: "default", label: props.text("Default", "默认") }] : []),
    ...(kind() === "view" ? [{ value: "tree", label: props.text("Tree", "树形") }] : []),
    { value: "picker", label: props.text("Picker", "选择器") },
    { value: "links", label: props.text("Links", "链接") },
    { value: "tabs", label: props.text("Tabs", "标签页") },
    { value: "segmented", label: props.text("Segmented control", "分段控件") },
    { value: "list", label: props.text("List", "列表") },
  ]
  function canAdd() {
    const item = editing()?.item
    if (kind() === "link")
      return (
        !!(label().trim() && href().trim()) &&
        (!item || !("href" in item) || item.href !== href().trim() || item.label !== label().trim())
      )
    if (!choice()) return false
    if (item && ("dimension" in item || "view" in item))
      return (
        choice() !== ("dimension" in item ? item.dimension : item.view) ||
        presentation() !== (item.presentation ?? "default") ||
        label().trim() !== (item.label ?? "")
      )
    return true
  }

  function add(event: SubmitEvent) {
    event.preventDefault()
    const name = region()
    if (!canAdd()) return
    const current = editing()
    if (current) {
      const item = { ...current.item }
      if ("href" in item) {
        item.href = href().trim()
        item.label = label().trim()
      } else if ("dimension" in item || "view" in item) {
        if ("dimension" in item) item.dimension = choice()
        else item.view = choice()
        if (label().trim()) item.label = label().trim()
        else delete item.label
        if (presentation() === "default") delete item.presentation
        else item.presentation = presentation() as typeof item.presentation
      } else return
      const updated = [...items(name)]
      updated[current.source.index] = item
      void save({ [name]: updated })
      return
    }
    const item = (
      kind() === "link"
        ? { href: href().trim(), label: label().trim() }
        : kind() === "action"
          ? { action: choice() }
          : { [kind()]: choice(), presentation: presentation() }
    ) as ChromeItem
    void save({ [name]: [...items(name), item] })
  }

  function moveWithin(control: ItemControl, shift: -1 | 1) {
    const { source, anchor } = control
    move(source, { region: source.region, index: source.index + (shift < 0 ? -1 : 2), anchor })
  }

  function remove(control: ItemControl) {
    const { source, anchor } = control
    void save(
      { [source.region]: items(source.region).filter((_, index) => index !== source.index) },
      { region: source.region, anchor },
    )
  }

  return (
    <>
      <For each={mounts()}>
        {(control) => (
          <Portal mount={control.node}>
            <Button
              class="docs-dev-layout-add"
              aria-label={
                control.node.hasAttribute("data-layout-picker")
                  ? props.text("Add item", "添加项目")
                  : addTo(control.region)
              }
              aria-haspopup="dialog"
              aria-expanded={anchor() === control.node.querySelector("button") ? "true" : "false"}
              disabled={busy()}
              onClick={(event) => open(control.region, event.currentTarget)}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M8 3.5v9m-4.5-4.5h9"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                />
              </svg>
              {control.region === "article" ? (
                <span
                  aria-hidden="true"
                  data-docs-layout-label={props.text("Add item", "添加项目")}
                />
              ) : (
                <span>{props.text("Add item", "添加项目")}</span>
              )}
            </Button>
          </Portal>
        )}
      </For>
      <For each={itemControls()}>
        {(control) => (
          <Portal mount={control.mount}>
            <MenuTrigger
              controller={itemMenu}
              payload={control}
              disabled={busy()}
              class="docs-dev-layout-item-menu"
              data-layout-item={props.studio ? itemName(control.item, props.text) : undefined}
              data-layout-placement={
                props.studio ? props.text(names[control.source.region]) : undefined
              }
              aria-label={actionsFor(control.item)}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 16 16"
                fill="currentColor"
                aria-hidden="true"
              >
                <circle cx="3.5" cy="8" r="1" />
                <circle cx="8" cy="8" r="1" />
                <circle cx="12.5" cy="8" r="1" />
              </svg>
            </MenuTrigger>
          </Portal>
        )}
      </For>
      <Menu
        controller={itemMenu}
        onPayloadChange={(payload) => setMenuControl(payload as ItemControl | undefined)}
      >
        <MenuContent
          align="end"
          sideOffset={4}
          class="docs-control-menu docs-control-menu--actions docs-dev-layout-menu"
        >
          <Show when={menuControl()} keyed>
            {(control) => {
              const { source, item, anchor } = control
              const destinations = regionOptions.filter(
                ({ value }) => value !== source.region && supported(value, item),
              )
              return (
                <>
                  <Show when={"href" in item || "view" in item || "dimension" in item}>
                    <MenuItem onSelect={() => editItem(control)}>{editName(item)}</MenuItem>
                  </Show>
                  <MenuItem disabled={source.index === 0} onSelect={() => moveWithin(control, -1)}>
                    {props.text("Move earlier", "上移")}
                  </MenuItem>
                  <MenuItem
                    disabled={source.index === items(source.region).length - 1}
                    onSelect={() => moveWithin(control, 1)}
                  >
                    {props.text("Move later", "下移")}
                  </MenuItem>
                  <Show when={destinations.length}>
                    <MenuSub>
                      <MenuSubTrigger data-docs-popup-option="">
                        {props.text("Move to", "移动到")}
                        <svg
                          class="docs-menu-submenu-chevron"
                          width="14"
                          height="14"
                          viewBox="0 0 16 16"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="m6 4 4 4-4 4"
                            stroke="currentColor"
                            stroke-width="1.5"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          />
                        </svg>
                      </MenuSubTrigger>
                      <MenuSubContent class="docs-control-menu docs-control-menu--actions docs-dev-layout-menu">
                        <For each={destinations}>
                          {(destination) => (
                            <MenuItem
                              onSelect={() => move(source, { region: destination.value, anchor })}
                            >
                              {props.text(destination.label)}
                            </MenuItem>
                          )}
                        </For>
                      </MenuSubContent>
                    </MenuSub>
                  </Show>
                  <MenuItem class="docs-dev-layout-menu-remove" onSelect={() => remove(control)}>
                    {props.text("Remove item", "移除项目")}
                  </MenuItem>
                </>
              )
            }}
          </Show>
        </MenuContent>
      </Menu>
      <Popover
        open={!!anchor()}
        onOpenChange={(open, details) => {
          if (open) return
          if (busy()) details.cancel()
          else setAnchor(undefined)
        }}
      >
        <PopoverContent
          anchor={anchor()}
          align="end"
          sideOffset={4}
          class="docs-control-menu docs-preference-popover docs-dev-layout-popover"
        >
          <form class="docs-preference-form" aria-busy={busy() ? "true" : undefined} onSubmit={add}>
            <div class="docs-preference-heading">
              <PopoverTitle class="docs-preference-title">
                {editing()
                  ? editName(editing()!.item)
                  : props.studio && placements().length > 1
                    ? props.text("Add item", "添加项目")
                    : addTo(region())}
              </PopoverTitle>
            </div>
            <div class="docs-preference-group">
              <Show when={placements().length > 1}>
                <div class="docs-preference-row">
                  <Select
                    label={props.text("Placement", "位置")}
                    showLabel
                    popup={preferencePopup}
                    items={placements().map(({ value, label }) => ({
                      value,
                      label: props.text(label),
                    }))}
                    value={region()}
                    disabled={busy()}
                    onValueChange={changePlacement}
                  />
                </div>
              </Show>
              <Show when={!editing()}>
                <div class="docs-preference-row">
                  <Select
                    label={props.text("Item type", "项目类型")}
                    showLabel
                    popup={preferencePopup}
                    items={kinds()}
                    value={kind()}
                    disabled={busy()}
                    onValueChange={(value) => {
                      setKind(value ?? "link")
                      setChoice("")
                      setPresentation("picker")
                    }}
                  />
                </div>
              </Show>
              <Show
                when={kind() === "link"}
                fallback={
                  <>
                    <div class="docs-preference-row">
                      <Select
                        label={choiceLabel()}
                        showLabel
                        popup={preferencePopup}
                        items={choices()}
                        value={choice() || null}
                        displayValue={choice() ? undefined : props.text("Choose…", "请选择")}
                        disabled={busy()}
                        onValueChange={(value) => setChoice(value ?? "")}
                      />
                    </div>
                    <Show when={kind() === "dimension" || kind() === "view"}>
                      <Show when={editing()}>
                        <Field class="docs-preference-row" name="label">
                          <FieldLabel>{props.text("Label", "显示名称")}</FieldLabel>
                          <Input
                            value={label()}
                            placeholder={choice()}
                            readonly={busy()}
                            onValueChange={setLabel}
                          />
                        </Field>
                      </Show>
                      <div class="docs-preference-row">
                        <Select
                          label={props.text("Presentation", "显示方式")}
                          showLabel
                          popup={preferencePopup}
                          items={presentations()}
                          value={presentation()}
                          disabled={busy()}
                          onValueChange={(value) => setPresentation(value ?? "picker")}
                        />
                      </div>
                    </Show>
                  </>
                }
              >
                <Field class="docs-preference-row" name="label">
                  <FieldLabel>{props.text("Link label", "链接文本")}</FieldLabel>
                  <Input
                    required
                    value={label()}
                    placeholder={props.text("Reference", "参考文档")}
                    readonly={busy()}
                    onValueChange={setLabel}
                  />
                </Field>
                <Field class="docs-preference-row" name="href">
                  <FieldLabel>{props.text("Link address", "链接地址")}</FieldLabel>
                  <Input
                    required
                    value={href()}
                    placeholder="/reference/"
                    readonly={busy()}
                    onValueChange={setHref}
                  />
                </Field>
              </Show>
            </div>
            <Show when={error()}>
              <p role="alert">{error()}</p>
            </Show>
            <div class="docs-preference-actions">
              <Button
                class="docs-preference-action"
                type="button"
                disabled={busy()}
                onClick={cancel}
              >
                {props.text("Cancel", "取消")}
              </Button>
              <Button
                class="docs-preference-action"
                type="submit"
                data-primary=""
                data-agent-confirm={props.text(
                  "Writes this item to the site layout",
                  "将此项目写入全站布局",
                )}
                disabled={busy() || !canAdd()}
              >
                {editing()
                  ? busy()
                    ? props.text("Saving…", "正在保存…")
                    : props.text("Save changes", "保存修改")
                  : busy()
                    ? props.text("Adding…", "正在添加…")
                    : props.text("Add item", "添加项目")}
              </Button>
            </div>
          </form>
        </PopoverContent>
      </Popover>
    </>
  )
}
