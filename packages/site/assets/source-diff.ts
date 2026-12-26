// Find the changed passages before rendering. Do not split user-visible characters
// when highlighting a small edit in a long paragraph.
function sharedEnds(a: string[], b: string[]) {
  const length = Math.min(a.length, b.length)
  let head = 0
  let tail = 0
  while (head < length && a[head] === b[head]) head++
  while (tail < length - head && a.at(-1 - tail) === b.at(-1 - tail)) tail++
  return { head, tail }
}

export function inlineChange(removed: string[], added: string[]) {
  if (
    removed.length !== 1 ||
    added.length !== 1 ||
    removed[0]!.length + added[0]!.length > 8192 ||
    typeof Intl.Segmenter !== "function"
  )
    return
  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" })
  const characters = (value: string) =>
    Array.from(segmenter.segment(value), (entry) => entry.segment)
  const a = characters(removed[0]!)
  const b = characters(added[0]!)
  const { head, tail } = sharedEnds(a, b)
  if (!head && !tail) return
  return {
    prefix: a.slice(0, head).join(""),
    removed: a.slice(head, a.length - tail).join(""),
    added: b.slice(head, b.length - tail).join(""),
    suffix: a.slice(a.length - tail).join(""),
  }
}

// Conflicts show two complete alternatives. Keep the shared words between
// edits (in particular MDX attribute names) out of the highlights.
export function conflictWords(mine: string[], disk: string[]) {
  const left = mine.join("\n")
  const right = disk.join("\n")
  if (!left || !right || left.length + right.length > 8192 || typeof Intl.Segmenter !== "function")
    return
  const words = new Intl.Segmenter(undefined, { granularity: "word" })
  const tokens = (text: string) => Array.from(words.segment(text), (part) => part.segment)
  const a = tokens(left)
  const b = tokens(right)
  const changes = lineChanges(a, b)
  function parts(side: "mine" | "disk", source: string[]) {
    const result: { value: string; changed: boolean }[] = []
    let start = 0
    for (const change of changes) {
      let at = side === "mine" ? change.from : change.to
      const edit = side === "mine" ? change.removed : change.added
      if (!edit.length) continue
      let end = at + edit.length
      // Keep spaces between changed words together, but leave spaces beside
      // unchanged words unmarked. An edit to whitespace alone still matters.
      if (edit.some((word) => word.trim())) {
        while (!source[at]!.trim()) at++
        while (!source[end - 1]!.trim()) end--
      }
      const value = source.slice(at, end).join("")
      const shared = source.slice(start, at).join("")
      const last = result.at(-1)
      if (last && !shared.trim()) last.value += shared + value
      else {
        if (shared) result.push({ value: shared, changed: false })
        result.push({ value, changed: true })
      }
      start = end
    }
    if (start < source.length) result.push({ value: source.slice(start).join(""), changed: false })
    return result
  }
  return { mine: parts("mine", a), disk: parts("disk", b) }
}

export function lineChanges(previous: string[], next: string[]) {
  const { head, tail } = sharedEnds(previous, next)
  const rows = previous.length - head - tail
  const cols = next.length - head - tail
  const ranges: { from: number; to: number; removed: string[]; added: string[] }[] = []
  let from = head
  let to = head
  function finish(i: number, j: number) {
    if (from !== i || to !== j)
      ranges.push({ from, to, removed: previous.slice(from, i), added: next.slice(to, j) })
    from = i + 1
    to = j + 1
  }

  // Use the longest common subsequence of the changed lines to keep distant
  // edits separate. Bound the table to 1 MiB even for pasted/generated files.
  const stride = cols + 1
  const cells = (rows + 1) * stride
  if (rows && cols && cells <= 512 * 1024) {
    const lengths = new Uint16Array(cells)
    for (let i = rows - 1; i >= 0; i--) {
      for (let j = cols - 1; j >= 0; j--) {
        const at = i * stride + j
        lengths[at] =
          previous[head + i] === next[head + j]
            ? lengths[at + stride + 1]! + 1
            : Math.max(lengths[at + stride]!, lengths[at + 1]!)
      }
    }
    let i = 0
    let j = 0
    while (i < rows && j < cols) {
      const at = i * stride + j
      // Keep ambiguous paragraph breaks with the unchanged paragraph that follows.
      if (!previous[head + i] && lengths[at] === lengths[at + 1]) j++
      else if (!next[head + j] && lengths[at] === lengths[at + stride]) i++
      else if (previous[head + i] === next[head + j]) {
        finish(head + i, head + j)
        i++
        j++
      } else if (lengths[at + stride]! >= lengths[at + 1]!) i++
      else j++
    }
  }
  finish(previous.length - tail, next.length - tail)
  return ranges
}

export function compareSource(before: string | null, after: string | null) {
  const previous = before?.split("\n") ?? []
  const ranges = lineChanges(previous, after?.split("\n") ?? [])
  return ranges.map(({ from, to, removed, added }, index) => {
    const prior = ranges[index - 1]
    const end = from + removed.length
    return {
      beforeLine: from + 1,
      afterLine: to + 1,
      removed,
      added,
      inline: inlineChange(removed, added),
      contextBefore: previous
        .slice(Math.max(prior ? prior.from + prior.removed.length : 0, from - 2), from)
        .join("\n")
        .trim(),
      contextAfter:
        index + 1 === ranges.length
          ? previous
              .slice(end, end + 2)
              .join("\n")
              .trim()
          : "",
    }
  })
}
