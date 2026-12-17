import { keydownHandler } from "prosemirror-keymap"
import { Plugin } from "prosemirror-state"
import { addRow, goToNextCell, isInTable, selectedRect, tableNodes } from "prosemirror-tables"
import type { TableAlignment } from "@docs-sdk-dev/core/content"

export const tables = tableNodes({
  tableGroup: "block",
  cellContent: "paragraph",
  cellAttributes: {
    align: {
      default: null,
      getFromDOM: (element) => {
        const align = element.getAttribute("align") ?? element.style.textAlign
        return align === "left" || align === "center" || align === "right" ? align : null
      },
      setDOMAttr: (value, attrs) => {
        if (value) attrs.align = value
      },
    },
  },
})

/** Keep editor transactions within the portable table model used by Markdown and native content. */
export function portableTables(report: (message: string) => void) {
  return new Plugin({
    filterTransaction(transaction) {
      if (!transaction.docChanged) return true
      const start = transaction.before.content.findDiffStart(transaction.doc.content)
      if (start == null) return true
      const end = transaction.before.content.findDiffEnd(transaction.doc.content)?.b ?? start
      let supported = true
      transaction.doc.nodesBetween(start, Math.max(start, end), (node) => {
        if (node.type.name !== "table") return supported && !node.isTextblock
        const header = node.child(0)
        supported &&=
          header.childCount > 0 &&
          node.content.content.every(
            (row, i) =>
              row.childCount === header.childCount &&
              row.content.content.every(
                (cell, col) =>
                  cell.type.name === (i === 0 ? "table_header" : "table_cell") &&
                  cell.attrs.colspan === 1 &&
                  cell.attrs.rowspan === 1 &&
                  !cell.attrs.colwidth &&
                  (cell.attrs.align == null || cell.attrs.align === header.child(col).attrs.align),
              ),
          )
        return false
      })
      if (!supported)
        report(
          "Use a rectangular table with one header row, unmerged cells and consistent column alignment.",
        )
      return supported
    },
    props: {
      handleKeyDown: keydownHandler({
        Tab: goToNextCell(1),
        "Shift-Tab": goToNextCell(-1),
        "Mod-Enter": (state, dispatch) => {
          if (!isInTable(state)) return false
          if (dispatch) {
            const rect = selectedRect(state)
            const tr = addRow(state.tr, rect, rect.bottom)
            const table = tr.doc.nodeAt(rect.tableStart - 1)!
            table.forEach((row, offset, index) => {
              if (index !== rect.bottom) return
              row.forEach((cell, cellOffset, column) => {
                const align = table.child(0).child(column).attrs.align as TableAlignment
                if (align)
                  tr.setNodeMarkup(rect.tableStart + offset + 1 + cellOffset, undefined, {
                    ...cell.attrs,
                    align,
                  })
              })
            })
            dispatch(tr.scrollIntoView())
          }
          return true
        },
      }),
      handleDOMEvents: {
        paste(_view, event) {
          const html = event.clipboardData?.getData("text/html")
          if (!html || !/<(?:table|td|th)\b/i.test(html)) return false
          const template = document.createElement("template")
          template.innerHTML = html
          if (
            !Array.from(template.content.querySelectorAll("td,th")).some((cell) =>
              ["colspan", "rowspan"].some(
                (attr) => cell.hasAttribute(attr) && cell.getAttribute(attr) !== "1",
              ),
            )
          )
            return false
          event.preventDefault()
          report("Pasted table contains merged cells. Separate them before pasting.")
          return true
        },
      },
    },
  })
}
