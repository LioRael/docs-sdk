import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/solid/tooltip"
import { Toolbar, ToolbarButton } from "@ui-sdk/solid/toolbar"
import { createSignal, onCleanup } from "solid-js"
import { tableCell, type TableAction } from "./table-input.ts"

const tools = [
  ["addRow", "Insert row below", "在下方插入行", "M3 4h18v8H3zM12 15v7m-3.5-3.5h7"],
  ["addColumn", "Insert column after", "在右侧插入列", "M4 3h8v18H4zM15 12h7m-3.5-3.5v7"],
  ["align", "Change column alignment", "更改列对齐方式", "M4 5h16M7 10h10M4 15h16M7 20h10"],
  ["removeRow", "Delete row", "删除行", "M3 4h18v8H3zM8.5 18.5h7"],
  ["removeColumn", "Delete column", "删除列", "M4 3h8v18H4zM15 12h7"],
] as const

export function TableBar(props: {
  text(english: string, chinese: string): string
  article: HTMLElement
  busy: boolean
  edit(cell: HTMLTableCellElement, action: TableAction): void
}) {
  const doc = props.article.ownerDocument
  const view = doc.defaultView!
  const lifetime = new AbortController()
  const { signal } = lifetime
  let bar: HTMLElement | undefined
  let active: HTMLTableCellElement | undefined
  let frame = 0
  let dismissed: HTMLTableCellElement | undefined
  const [header, setHeader] = createSignal(false)
  const [single, setSingle] = createSignal(false)
  function mark(cell?: HTMLTableCellElement) {
    if (active === cell) return
    active?.removeAttribute("data-docs-active-cell")
    active = cell
    cell?.setAttribute("data-docs-active-cell", "")
  }
  function draw() {
    frame = 0
    if (!bar?.showPopover) return
    const selection = doc.getSelection()
    const cell = bar.contains(doc.activeElement)
      ? active
      : doc.activeElement === props.article && selection?.isCollapsed
        ? tableCell(selection.focusNode)
        : undefined
    mark(cell)
    if (cell !== dismissed) dismissed = undefined
    const table = cell?.closest("table")!
    const bounds = table?.parentElement?.getBoundingClientRect()
    const pane = props.article.closest("[data-docs-layout] > main")?.getBoundingClientRect()
    const top = Math.max(0, pane?.top ?? 0),
      bottom = Math.min(pane?.bottom ?? view.innerHeight, view.innerHeight)
    if (!cell || dismissed || !bounds || bounds.bottom < top || bounds.top > bottom) {
      if (bar.matches(":popover-open")) bar.hidePopover()
      return
    }
    setHeader(cell.tagName === "TH")
    setSingle(table.rows[0]!.cells.length === 1)
    if (!bar.matches(":popover-open")) bar.showPopover()
    const x = Math.max(8, Math.min(bounds.right, view.innerWidth - 8) - bar.offsetWidth)
    const above = bounds.top - bar.offsetHeight - 8
    // Keep the controls still when tabbing, and clear of the edited line
    // when the table extends beyond the scrolling pane.
    const y =
      above >= top
        ? above
        : cell.getBoundingClientRect().top > top + bar.offsetHeight + 12
          ? top + 6
          : Math.min(bounds.bottom + 8, bottom - bar.offsetHeight - 6)
    bar.style.left = Math.round(x) + "px"
    bar.style.top = Math.round(y) + "px"
  }
  function schedule() {
    if (!frame) frame = view.requestAnimationFrame(draw)
  }
  function run(action: TableAction) {
    if (!active || !active.isConnected || props.busy) return
    props.edit(active, action)
    schedule()
  }
  doc.addEventListener("selectionchange", schedule, { signal })
  doc.addEventListener("focusin", schedule, { signal })
  doc.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape" && !event.isComposing && bar?.matches(":popover-open")) {
        dismissed = active
        bar.hidePopover()
        event.preventDefault()
      }
    },
    { signal },
  )
  view.addEventListener("resize", schedule, { signal })
  view.addEventListener("scroll", schedule, { signal, capture: true, passive: true })
  onCleanup(() => {
    mark()
    lifetime.abort()
    view.cancelAnimationFrame(frame)
    if (bar?.matches(":popover-open")) bar.hidePopover()
  })
  return (
    <div
      ref={(node: HTMLDivElement) => {
        bar = node
      }}
      popover="manual"
      class="docs-dev-edit-popover docs-dev-table-tools"
    >
      <Toolbar aria-label={props.text("Edit table", "编辑表格")} class="docs-dev-editor-format">
        {tools.map(([action, label, zh, path]) => (
          <Tooltip type="description" closeDelay={120}>
            <ToolbarButton
              render={(trigger) => <TooltipTrigger {...trigger} />}
              aria-label={props.text(label, zh)}
              disabled={
                props.busy ||
                (action === "removeRow" && header()) ||
                (action === "removeColumn" && single())
              }
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => run(action)}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                width="18"
                height="18"
                stroke="currentColor"
                fill="none"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="1.8"
              >
                <path d={path} />
              </svg>
            </ToolbarButton>
            <TooltipContent sideOffset={8}>{props.text(label, zh)}</TooltipContent>
          </Tooltip>
        ))}
      </Toolbar>
    </div>
  )
}
