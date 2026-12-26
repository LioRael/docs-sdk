import { lineChanges } from "./source-diff.ts"

export type Conflict = {
  line: number
  original: string[]
  mine: string[]
  disk: string[]
}

export type Resolution = "mine" | "disk" | { lines: string[] }

// All positions refer to the common base. A gap before or after a replacement
// belongs to neither side. Two insertions in the same gap need a decision.
export function mergeSource(original: string, mine: string, disk: string) {
  const base = original.split("\n")
  const changes = (source: string, side: "mine" | "disk") =>
    lineChanges(base, source.split("\n")).map(({ from, added, removed }) => ({
      from,
      end: from + removed.length,
      added,
      side,
    }))
  const edits = [...changes(mine, "mine"), ...changes(disk, "disk")].sort(
    (a, b) => a.from - b.from || a.end - b.end,
  )
  const conflicts: Conflict[] = []
  const parts: (string[] | number)[] = []
  let cursor = 0
  for (let i = 0; i < edits.length;) {
    const start = i
    const from = edits[i]!.from
    let end = edits[i++]!.end
    while (i < edits.length) {
      const edit = edits[i]!
      if (edit.from >= end && !(edit.from === from && edit.end === from)) break
      end = Math.max(end, edit.end)
      i++
    }
    parts.push(base.slice(cursor, from))
    cursor = end

    if (i === start + 1) {
      parts.push(edits[start]!.added)
      continue
    }
    function project(side: "mine" | "disk") {
      const result: string[][] = []
      let at = from
      for (let j = start; j < i; j++) {
        const edit = edits[j]!
        if (edit.side !== side) continue
        result.push(base.slice(at, edit.from), edit.added)
        at = edit.end
      }
      result.push(base.slice(at, end))
      return result.flat()
    }
    const local = project("mine")
    const current = project("disk")
    if (local.length === current.length && local.every((line, j) => line === current[j])) {
      parts.push(local)
    } else {
      parts.push(conflicts.length)
      conflicts.push({
        line: from + 1,
        original: base.slice(from, end),
        mine: local,
        disk: current,
      })
    }
  }
  parts.push(base.slice(cursor))
  return {
    conflicts,
    resolve(choices: readonly (Resolution | undefined)[] = []) {
      const result: string[][] = []
      for (const part of parts) {
        if (typeof part !== "number") result.push(part)
        else {
          const choice = choices[part]
          if (choice === undefined) return
          result.push(typeof choice === "string" ? conflicts[part]![choice] : choice.lines)
        }
      }
      return result.flat().join("\n")
    },
  }
}
