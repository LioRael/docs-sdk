import { isGecko, listAttribute } from "./markdown-input.ts"

type Lists = ReadonlyMap<HTMLElement, unknown>

function rootList(node: Node, lists: Lists) {
  const parent = node instanceof Element ? node : node.parentElement
  const root = parent?.closest<HTMLElement>(".prose > :is(ul,ol)")
  if (root && (root.hasAttribute(listAttribute) || lists.get(root))) return root
}

function checkbox(checked: boolean) {
  return (
    '<input type="checkbox" data-docs-editor-task tabindex="-1" aria-label="Complete task"' +
    (checked ? " checked" : "") +
    ">"
  )
}

export function taskInput(event: InputEvent, edit: Range, lists: Lists) {
  const node = edit.startContainer
  if (
    !event.cancelable ||
    event.isComposing ||
    !edit.collapsed ||
    event.inputType !== "insertText" ||
    event.data !== " " ||
    edit.startOffset !== 3 ||
    !(node instanceof Text) ||
    !node.parentElement?.matches("li") ||
    node.previousSibling ||
    !rootList(node, lists)
  )
    return
  const prefix = node.data.slice(0, 3)
  if (!/^\[[ xX]\]$/.test(prefix)) return
  // Keep a caret stop after a lone checkbox for both insertion and native
  // redo. Otherwise Gecko puts the task label in the following paragraph.
  const stop = isGecko() && node.length === 3 && !node.nextSibling ? "<br>" : ""
  return (selection: Selection) => {
    selection.setBaseAndExtent(node, 0, node, 3)
    return node.ownerDocument.execCommand("insertHTML", false, checkbox(prefix !== "[ ]") + stop)
  }
}

// Keep native undo for indentation and checkbox toggles. Don't intercept Tab
// outside a proven list or when it would trap focus on the first item.
export function mountListInput(
  article: HTMLElement,
  lists: Lists,
  signal: AbortSignal,
  busy: () => boolean,
  perform: (event: Event, command: () => boolean) => void,
) {
  const doc = article.ownerDocument
  article.addEventListener(
    "input",
    (event) => {
      if (!(event instanceof InputEvent) || event.inputType !== "deleteContentBackward") return
      const selection = doc.getSelection()
      const list = selection?.focusNode
      if (
        !selection?.isCollapsed ||
        !(list instanceof Element) ||
        !list.hasAttribute(listAttribute)
      )
        return
      // After a join Firefox can leave the caret on the list itself, where
      // the next keystroke would cross the protected item boundary.
      const item = list.childNodes[selection.focusOffset - 1]
      if (item instanceof HTMLLIElement && item.lastChild instanceof Text)
        selection.collapse(item.lastChild, item.lastChild.length)
    },
    { signal },
  )

  const buttons = article.querySelectorAll<HTMLInputElement>('li > input[type="checkbox"]:disabled')
  for (const box of buttons) {
    if (!rootList(box, lists)) continue
    box.disabled = false
    box.tabIndex = -1
    box.setAttribute("aria-label", "Complete task")
    signal.addEventListener(
      "abort",
      () => {
        box.disabled = true
        box.removeAttribute("aria-label")
        box.removeAttribute("tabindex")
      },
      { once: true },
    )
  }

  function toggle(event: Event, box: HTMLInputElement) {
    const selection = doc.getSelection()
    if (!selection || !rootList(box, lists)) return
    event.preventDefault()
    if (busy()) return
    const item = box.parentElement!
    const focus = selection.focusNode
    const before = doc.createRange()
    before.selectNodeContents(item)
    if (focus && item.contains(focus)) before.setEnd(focus, selection.focusOffset)
    let offset = before.toString().length
    article.focus({ preventScroll: true })
    perform(event, () => {
      const range = doc.createRange()
      range.selectNode(box)
      selection.removeAllRanges()
      selection.addRange(range)
      const checked = !box.hasAttribute("checked")
      // Blink reports false for some successful replacements of form controls.
      doc.execCommand("insertHTML", false, checkbox(checked))
      if (item.querySelector("input")?.hasAttribute("checked") !== checked) return false
      // Blink can replace or split the following text node during insertHTML.
      const walker = doc.createTreeWalker(item, NodeFilter.SHOW_TEXT)
      for (let leaf = walker.nextNode(); leaf; leaf = walker.nextNode()) {
        const length = leaf.textContent?.length ?? 0
        if (length && offset <= length) {
          selection.collapse(leaf, offset)
          return true
        }
        offset -= length
      }
      selection.collapse(item, item.childNodes.length)
      return true
    })
  }

  article.addEventListener(
    "mousedown",
    (event) => {
      if (event.target instanceof HTMLInputElement && rootList(event.target, lists))
        event.preventDefault()
    },
    { signal },
  )
  article.addEventListener(
    "click",
    (event) => {
      if (event.target instanceof HTMLInputElement && event.target.type === "checkbox")
        toggle(event, event.target)
    },
    { signal },
  )

  article.addEventListener(
    "keydown",
    (event) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        busy() ||
        doc.activeElement !== article
      )
        return
      const tab = event.key === "Tab" && !event.ctrlKey && !event.metaKey
      const enter = event.key === "Enter" && event.metaKey !== event.ctrlKey && !event.shiftKey
      if (!tab && !enter) return
      const selection = doc.getSelection()
      const node = selection?.focusNode
      if (!selection?.isCollapsed || !node || !article.contains(node)) return
      const root = rootList(node, lists)
      const item = (node instanceof Element ? node : node.parentElement)?.closest("li")
      if (!root || !item) return
      if (enter) {
        const box = item.querySelector<HTMLInputElement>(':scope > input[type="checkbox"]')
        if (box) toggle(event, box)
        return
      }
      if (event.shiftKey ? item.parentElement === root : !item.previousElementSibling) return
      perform(event, () => doc.execCommand(event.shiftKey ? "outdent" : "indent"))
    },
    { signal },
  )
}
