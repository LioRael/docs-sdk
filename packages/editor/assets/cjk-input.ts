const punctuation = new Map([
  [",", "，"],
  [".", "。"],
  [":", "："],
  [";", "；"],
  ["!", "！"],
  ["?", "？"],
])
const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
const followsCjk = new RegExp(cjk.source + "[”’」』）】》〉〕］｝]*$", "u")
const precedesCjk = new RegExp("^" + cjk.source, "u")

// Decide on the typed character only. Don't rewrite existing prose, pasted
// text, or a composition to add spacing. CSS can space scripts at layout time.
export function cjkPunctuation(text: string, offset: number, key: string) {
  const quote = key === '"' || key === "'"
  const wide = quote ? (key === '"' ? "“" : "‘") : punctuation.get(key)
  if (!wide) return
  const left = text.slice(0, offset)
  const right = text.slice(offset, offset + 2)
  if (
    !followsCjk.test(left) &&
    !precedesCjk.test(right) &&
    !(quote && /[，。！？：；]$/u.test(left))
  )
    return
  // Keep numbers, list prefixes, escapes, URLs and unfinished inline code
  // literal while the writer is still entering Markdown.
  const token = left.split(/\s/u).at(-1)!
  if (
    /[\\\d]$/.test(left) ||
    (key === "." && /^[\w/]/.test(right)) ||
    /[\/@]|www\./iu.test(token) ||
    left.split("`").length % 2 === 0
  )
    return
  if (quote) {
    const close = wide === "“" ? "”" : "’"
    if (right.startsWith(close) || left.lastIndexOf(wide) > left.lastIndexOf(close)) return close
    if (/[a-z]$/i.test(left)) return
  }
  return wide
}

// Keep a literal punctuation keystroke in the native history. Undoing
// conversion should leave that keystroke intact, ready to keep writing.
export function convertPunctuation(
  selection: Selection,
  node: Text,
  offset: number,
  key: string,
  wide: string,
) {
  const doc = node.ownerDocument
  if (!doc.execCommand("insertText", false, key)) return false
  if (selection.focusNode !== node || selection.focusOffset !== offset + 1) return true
  selection.setBaseAndExtent(node, offset, node, offset + 1)
  if (!doc.execCommand("insertHTML", false, wide)) selection.collapseToEnd()
  return true
}
