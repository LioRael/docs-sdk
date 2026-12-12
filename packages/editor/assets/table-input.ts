type Alignment = "left" | "center" | "right" | null
type Cell = { from: number; to: number; value: string; locked?: boolean }
export type TableTarget = {
  line: number
  range: readonly [number, number]
  rows: Cell[][]
  align: Alignment[]
}
export type TableRegion = {
  kind: "table"
  node: HTMLElement
  target: TableTarget
  tabIndex: string | null
}
export type TableAction =
  "addRow" | "addColumn" | "removeRow" | "removeColumn" | "left" | "right" | "up" | "down" | "align"
const cellID = "data-docs-editor-cell"

export function bindTables(
  article: HTMLElement,
  allowed: ReadonlySet<string>,
  revision: string,
  targets: readonly TableTarget[],
) {
  const regions: TableRegion[] = []
  if (!targets.length) return regions
  const candidates = article.querySelectorAll<HTMLTableElement>(
    ":scope > section[id] > .prose > .table-scroll > table[data-docs-editor-source]:only-child",
  )
  const byStamp = new Map<string, HTMLTableElement | null>()
  for (const candidate of candidates) {
    const stamp = candidate.getAttribute("data-docs-editor-source")!
    byStamp.set(stamp, byStamp.has(stamp) ? null : candidate)
  }
  for (const target of targets) {
    const table = byStamp.get(revision + ":" + target.line)
    if (
      !table ||
      !allowed.has(table.closest("section[id]")!.id) ||
      table.rows.length !== target.rows.length ||
      !Array.from(table.rows).every(
        (row, i) =>
          row.cells.length === target.align.length &&
          Array.from(row.cells).every((cell, j) => {
            const original = target.rows[i]![j]!
            return (
              cell.textContent === original.value &&
              (original.locked || !cell.childElementCount) &&
              cell.getAttribute("align") === target.align[j]
            )
          }),
      )
    )
      continue
    for (const row of table.rows)
      for (const cell of row.cells) {
        const i = row.rowIndex,
          j = cell.cellIndex
        cell.setAttribute(cellID, i + ":" + j)
        if (target.rows[i]![j]!.locked) cell.contentEditable = "false"
      }
    const node = table.parentElement!
    regions.push({ kind: "table", node, target, tabIndex: node.getAttribute("tabindex") })
    // A focusable reading scroller can capture Tab before the editing host.
    node.removeAttribute("tabindex")
  }
  return regions
}

export function restoreTable({ node, tabIndex }: TableRegion) {
  if (tabIndex !== null) node.setAttribute("tabindex", tabIndex)
  for (const cell of node.querySelectorAll("[" + cellID + "]")) {
    cell.removeAttribute(cellID)
    cell.removeAttribute("contenteditable")
    cell.removeAttribute("data-docs-active-cell")
  }
}

export function tableCell(node: Node | null) {
  const cell = (
    node instanceof Element ? node : node?.parentElement
  )?.closest<HTMLTableCellElement>("th, td")
  if (cell?.closest('[data-docs-editor-field="table"]') && cell.contentEditable !== "false")
    return cell
}

function focusCell(cell: HTMLTableCellElement | undefined) {
  if (!cell) return
  const doc = cell.ownerDocument
  const selection = doc.getSelection()
  if (!selection) return
  selection.selectAllChildren(cell)
  selection.collapseToEnd()
  cell.scrollIntoView({ block: "nearest", inline: "nearest" })
}

// Replacing the contents of the scroll wrapper makes one structural edit
// in the same native undo stack as text, instead of mutating the live rows.
export function changeTable(
  cell: HTMLTableCellElement,
  action: TableAction,
  column = cell.cellIndex,
) {
  const current = cell.closest("table")!
  const wrapper = current.parentElement!
  const doc = cell.ownerDocument
  const table = current.cloneNode(true) as HTMLTableElement
  table.querySelector("[data-docs-active-cell]")?.removeAttribute("data-docs-active-cell")
  let r = (cell.parentElement as HTMLTableRowElement).rowIndex
  let c = column
  const rows = Array.from(table.rows)
  const header = rows[0]!
  const width = header.cells.length
  function empty(row: HTMLTableRowElement, index: number) {
    const next = doc.createElement(row === header ? "th" : "td")
    next.setAttribute(cellID, "")
    next.append(doc.createElement("br"))
    row.insertBefore(next, row.cells[index] ?? null)
    return next
  }
  switch (action) {
    case "addRow": {
      const body = table.tBodies[0] ?? table.createTBody()
      const row = body.insertRow(r++)
      for (const head of header.cells) {
        const next = empty(row, head.cellIndex)
        const align = head.getAttribute("align")
        if (align) next.setAttribute("align", align)
      }
      break
    }
    case "removeRow":
      if (!r) return false
      table.deleteRow(r)
      if (r >= table.rows.length) r--
      break
    case "addColumn":
      for (const row of rows) empty(row, c + 1)
      c++
      break
    case "removeColumn":
      if (width === 1) return false
      for (const row of rows) row.deleteCell(c)
      if (c >= width - 1) c--
      break
    case "align": {
      const current = header.cells[c]!.getAttribute("align")
      const next = current === "center" ? "right" : current === "right" ? "left" : "center"
      for (const row of rows) row.cells[c]!.setAttribute("align", next)
      break
    }
    case "left":
    case "right": {
      const move = action === "left" ? -1 : 1
      if (c + move < 0 || c + move >= width) return false
      for (const row of rows) {
        const index = Math.min(c, c + move)
        row.cells[index]!.before(row.cells[index + 1]!)
      }
      c += move
      break
    }
    case "up":
    case "down": {
      const move = action === "up" ? -1 : 1
      if (r === 0 || r + move < 1 || r + move >= rows.length) return false
      const index = Math.min(r, r + move)
      rows[index]!.before(rows[index + 1]!)
      r += move
      break
    }
  }
  const root = wrapper.closest<HTMLElement>("[data-docs-editor-surface]")!
  root.focus({ preventScroll: true })
  // Treat the old table as a single object. Range normalization in WebKit
  // and Gecko can otherwise move the insertion point inside a table cell.
  const selection = doc.getSelection()
  if (!selection) return false
  current.contentEditable = "false"
  let inserted = false
  try {
    selection.selectAllChildren(wrapper)
    inserted = doc.execCommand("insertHTML", false, table.outerHTML)
    // WebKit can normalize a selection around a non-editable table to a
    // collapsed range. Give both boundaries editable text for that case.
    if (current.isConnected && wrapper.childElementCount === 1) {
      const start = doc.createTextNode("\u200b")
      const end = doc.createTextNode("\u200b")
      current.before(start)
      current.after(end)
      try {
        selection.setBaseAndExtent(start, 0, end, 1)
        inserted = doc.execCommand("insertHTML", false, table.outerHTML)
      } finally {
        start.remove()
        end.remove()
      }
    }
  } finally {
    current.removeAttribute("contenteditable")
  }
  if (!inserted && current.isConnected) {
    focusCell(cell)
    return false
  }
  const result = wrapper.querySelector("table")
  const target = result?.rows[r]?.cells[c]
  focusCell(
    (target && tableCell(target)) ||
      result?.querySelector<HTMLTableCellElement>(":is(th,td):not([contenteditable=false])") ||
      undefined,
  )
  return true
}

export function navigateTable(cell: HTMLTableCellElement, backwards: boolean, vertical: boolean) {
  const table = cell.closest("table")!
  const step = backwards ? -1 : 1
  let row = (cell.parentElement as HTMLTableRowElement).rowIndex
  let col = cell.cellIndex
  const width = table.rows[0]!.cells.length
  for (;;) {
    if (vertical) row += step
    else {
      col += step
      if (col === width) {
        col = 0
        row++
      } else if (col < 0) {
        col = width - 1
        row--
      }
    }
    const candidate = table.rows[row]?.cells[col]
    if (!candidate) break
    if (tableCell(candidate)) {
      focusCell(candidate)
      return true
    }
  }
  if (!backwards) return changeTable(cell, "addRow", vertical ? cell.cellIndex : 0)
  return false
}

export function tableReplacement(
  source: string,
  { node, target }: TableRegion,
  escape: (value: string) => string,
) {
  const table = node.querySelector<HTMLTableElement>(":scope > table:only-child")
  const header = table?.rows[0]
  const invalid = "The table structure changed unexpectedly. Undo the change before saving."
  if (!table || !header?.cells.length || table.tHead?.rows.length !== 1) throw new Error(invalid)
  const raw = source.slice(...target.range)
  const eol = raw.includes("\r\n") ? "\r\n" : "\n"
  const align = Array.from(header.cells, (cell) => cell.getAttribute("align"))
  let same =
    table.rows.length === target.rows.length &&
    align.length === target.align.length &&
    align.every((a, i) => a === target.align[i])
  const lines: string[] = []
  const edits: { from: number; to: number; text: string }[] = []
  const seen = new Set<string>()
  for (const row of table.rows) {
    if (row.cells.length !== align.length) throw new Error(invalid)
    const values: string[] = []
    for (const cell of row.cells) {
      const id = cell.getAttribute(cellID)
      if (id === null || (id && seen.has(id))) throw new Error(invalid)
      if (id) seen.add(id)
      const [r, c] = id.split(":")
      const original = id ? target.rows[Number(r)]?.[Number(c)] : undefined
      if (id && !original) throw new Error(invalid)
      if (id !== row.rowIndex + ":" + cell.cellIndex) same = false
      const value = cell.textContent.replace(/\u00a0/g, " ").trim()
      if (
        original?.locked
          ? cell.textContent !== original.value
          : cell.querySelector(":not(br)") || /[\r\n]/.test(value)
      )
        throw new Error(invalid)
      if (original && (original.locked || value === original.value))
        values.push(raw.slice(original.from, original.to))
      else {
        const text = escape(value)
        if (original) {
          // An empty outside cell needs an explicit outside pipe. Otherwise
          // the previous delimiter becomes the edge and a column disappears.
          if (!text && (cell.cellIndex === 0 || cell.cellIndex === align.length - 1)) same = false
          edits.push({ from: original.from, to: original.to, text })
        }
        values.push(text)
      }
    }
    lines.push("| " + values.join(" | ") + " |")
    if (!row.rowIndex)
      lines.push(
        "| " +
          align
            .map((a) =>
              a === "center" ? ":---:" : a === "right" ? "---:" : a === "left" ? ":---" : "---",
            )
            .join(" | ") +
          " |",
      )
  }
  if (!same) return lines.join(eol)
  let result = raw
  for (const { from, to, text } of edits.reverse())
    result = result.slice(0, from) + text + result.slice(to)
  return result
}
