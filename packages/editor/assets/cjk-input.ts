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
  const wide = punctuation.get(key)
  if (!wide) return
  const left = text.slice(0, offset)
  const right = text.slice(offset, offset + 2)
  if (!followsCjk.test(left) && !precedesCjk.test(right)) return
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
  return wide
}
