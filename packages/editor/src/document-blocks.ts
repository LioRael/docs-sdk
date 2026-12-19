import type { EditSource } from "./headless.ts"
import { literal, writeCodeSpan } from "./inline-markdown.ts"

type Leaf = { text: string; path: string[]; choices?: readonly string[] }
type Block = { kind: string; runs: Leaf[] }
export type SourceBlock = {
  children?: SourceBlock[]
  index: number
  from: number
  to: number
  kind: string
  runs: (Leaf & { from: number; to: number })[]
}
export type ProposedBlock = Block & {
  origin: number
  created?: string
  anchor?: number
  side?: "before" | "after"
}
export type DocumentChange = {
  before: ProposedBlock[]
  after: ProposedBlock[]
  moves?: { block: ProposedBlock; position: "start" | "end"; destination?: number }[]
  removed?: number[]
  included?: number[]
}
export type Destination = { path: number[]; label: string }

export function blockName({ kind, runs }: Block) {
  if (kind === "component") return runs[0]?.path[0]
  return kind.charAt(0).toUpperCase() + kind.slice(1)
}
export function disclose({ kind, runs }: Block): Block {
  return {
    kind,
    runs: runs.map(({ text, path, choices }) => ({
      text,
      path: [...path],
      ...(choices && { choices }),
    })),
  }
}
export function adjacent(source: string, selected: SourceBlock[]) {
  return selected.every(
    (block, i) =>
      !i ||
      (block.index === selected[i - 1]!.index + 1 &&
        /^\s*$/.test(source.slice(selected[i - 1]!.to, block.from))),
  )
}
function prefix(kind: string) {
  if (kind === "paragraph") return ""
  if (!/^h[2-6]$/.test(kind)) throw Error("Unknown block type.")
  return "#".repeat(Number(kind[1])) + " "
}
function formatted(value: string, marks: string[], adjacentStar = false) {
  if (!marks.length) return value
  if (!value.trim() || value.trim() !== value)
    throw Error("Choose text without surrounding spaces for formatting.")
  if (new Set(marks).size !== marks.length) throw Error("Duplicate formatting.")
  const tokens: string[] = []
  for (const mark of marks) {
    // Adjacent asterisks can parse as emphasis outside strong regardless of the reviewed order.
    const symbol = adjacentStar ? "_" : "*"
    if (mark !== "delete" && mark !== "strong" && mark !== "emphasis")
      throw Error("Invalid formatting.")
    const token = mark === "delete" ? "~~" : mark === "strong" ? symbol.repeat(2) : symbol
    tokens.push(token)
    adjacentStar = token.startsWith("*")
  }
  return tokens.join("") + value + tokens.reverse().join("")
}

function render(source: string, original: SourceBlock, next: ProposedBlock) {
  if (original.runs.length !== next.runs.length) throw Error("The text paths changed.")
  let raw = source.slice(original.from, original.to)
  for (let j = original.runs.length - 1; j >= 0; j--) {
    const leaf = original.runs[j]!
    const run = next.runs[j]!
    const a = leaf.from - original.from,
      b = leaf.to - original.from
    let value = raw.slice(a, b)
    if (leaf.text !== run.text) {
      if (leaf.choices) {
        if (!leaf.choices.includes(run.text)) throw Error("Choose a declared property value.")
        value = run.text
      } else if (leaf.path.at(-1) === "inlineCode") {
        value = writeCodeSpan(run.text, { mark: "inlineCode", raw: value, value: leaf.text })
      } else value = literal(run.text)
    }
    if (leaf.path.some((p, i) => p !== run.path[i])) throw Error("Cannot remove a protected mark.")
    if (run.path.length !== leaf.path.length) {
      const marks = run.path.slice(leaf.path.length)
      if (
        leaf.choices ||
        leaf.path.includes("inlineCode") ||
        run.path.length > 16 ||
        marks.some((mark) => leaf.path.includes(mark))
      )
        throw Error("Invalid formatting target.")
      value = formatted(value, marks, source[leaf.from - 1] === "*" || source[leaf.to] === "*")
    }
    raw = raw.slice(0, a) + value + raw.slice(b)
  }
  if (next.kind !== original.kind) {
    if (original.kind !== "paragraph" && !/^h[2-6]$/.test(original.kind))
      throw Error("Cannot convert this block.")
    raw =
      prefix(next.kind) + (original.kind === "paragraph" ? raw : raw.replace(/^#{2,6}[ \t]+/, ""))
  }
  return raw
}

export type SectionPreview = { id: string; html: string }

export type PreviewFields = Pick<
  EditSource,
  "revision" | "prose" | "listItems" | "tables" | "fences"
>
export type Snapshot = {
  source: string
  blocks: SourceBlock[]
  sections?: SectionPreview[]
  fields?: PreviewFields
}

export function siblings(roots: SourceBlock[], path: readonly number[]) {
  let items = roots
  for (const index of path) {
    const children = items[index]?.children
    if (!children) throw Error("The selected component changed.")
    items = children
  }
  return items
}
export function acceptsProse(roots: SourceBlock[], path: readonly number[]) {
  if (!path.length) return true
  const owner = siblings(roots, path.slice(0, -1))[path.at(-1)!]!
  return !["Tabs", "Accordions", "Steps"].includes(blockName(owner)!)
}
export function removable(roots: SourceBlock[], path: readonly number[], selected: SourceBlock[]) {
  if (!path.length || !acceptsProse(roots, path) || siblings(roots, path).length < 2) return []
  return selected.flatMap((b, i) =>
    b.kind === "component" || b.runs.some((r) => r.choices || r.path.some((p) => /^[A-Z]/.test(p)))
      ? []
      : [i + 1],
  )
}

// Paths and container names never leave the host. Never select both a container and its children.
export function sourcePaths(roots: SourceBlock[], selected: SourceBlock[]) {
  const paths = new Map<SourceBlock, number[]>()
  function visit(items: SourceBlock[], at: number[]) {
    for (const [i, b] of items.entries()) {
      if (selected.includes(b)) paths.set(b, at)
      else if (b.children) visit(b.children, [...at, i])
    }
  }
  visit(roots, [])
  if (paths.size !== selected.length) throw Error("Choose disjoint blocks from the current draft.")
  return selected.map((b) => paths.get(b)!)
}

export function moveGrant(roots: SourceBlock[], paths: number[][], target: Destination) {
  const to = siblings(roots, target.path)
  return paths.flatMap((p, i) => {
    const from = siblings(roots, p)
    return from !== to && acceptsProse(roots, p) ? [i + 1] : []
  })
}

export function destinations(roots: SourceBlock[], selected: SourceBlock[]) {
  const options: Destination[] = []
  if (!selected.length) return options
  const paths = sourcePaths(roots, selected)
  function visit(items: SourceBlock[], at: number[], label: string) {
    const target = { path: at, label }
    if (acceptsProse(roots, at) && moveGrant(roots, paths, target).length) options.push(target)
    for (const [i, b] of items.entries()) {
      if (b.children?.length && !selected.includes(b))
        visit(b.children, [...at, i], label + " › " + (i + 1) + ". " + blockName(b))
    }
  }
  visit(roots, [], "Document")
  return options
}

function newBlock(b: ProposedBlock) {
  const run = b.runs[0]
  if (!run || b.runs.length !== 1) throw Error("Invalid new block.")
  return prefix(b.kind) + formatted(literal(run.text), run.path)
}

/** Resolve every origin and destination before patching any of the native source. */
export async function documentCandidate(
  source: string,
  roots: SourceBlock[],
  path: number[],
  selected: SourceBlock[],
  change: DocumentChange,
  destination: Destination | Destination[] | undefined,
  parse: (value: string) => Promise<Snapshot>,
) {
  const { after, moves = [] } = change
  if (!selected.length) throw Error("Select at least one block.")
  const paths = sourcePaths(roots, selected)
  const sources = new Set(paths)
  const mixed = sources.size > 1
  if (!mixed && siblings(roots, paths[0]!) !== siblings(roots, path))
    throw Error("The source changed.")
  const targets = Array.isArray(destination) ? destination : destination ? [destination] : []
  const granted = moves.length ? destinations(roots, selected) : []
  const touched = new Set(paths)
  const incoming = new Map<SourceBlock[], { start: ProposedBlock[]; end: ProposedBlock[] }>()
  for (const move of moves) {
    const index = move.destination ?? (targets.length === 1 ? 1 : 0)
    const target = targets[index - 1]
    if (
      !Number.isSafeInteger(index) ||
      !target ||
      !granted.some((d) => d.path.join(".") === target.path.join("."))
    )
      throw Error("Choose a valid destination.")
    if (move.position !== "start" && move.position !== "end") throw Error("Invalid move position.")
    if (
      move.block.origin === 0
        ? !move.block.created
        : !moveGrant(roots, paths, target).includes(move.block.origin)
    )
      throw Error("Invalid move destination.")
    const to = siblings(roots, target.path)
    touched.add(target.path)
    const group = incoming.get(to) ?? { start: [], end: [] }
    group[move.position].push(move.block)
    incoming.set(to, group)
  }
  const created = [...after, ...moves.map((m) => m.block)].flatMap((b) =>
    b.created ? [b.created] : [],
  )
  if (new Set(created).size !== created.length) throw Error("Duplicate insertion.")
  const kept = after.filter((b) => b.origin !== 0)
  const origins = [...kept, ...moves.map((m) => m.block).filter((b) => b.origin !== 0)].map(
    (b) => b.origin,
  )
  if (
    new Set(origins).size !== origins.length ||
    origins.some((n) => !Number.isSafeInteger(n) || !selected[n - 1])
  )
    throw Error("Invalid original block.")
  const allowed = selected.flatMap((b, i) =>
    removable(roots, paths[i]!, [b]).length ? [i + 1] : [],
  )
  const omitted = selected.flatMap((_, i) => (origins.includes(i + 1) ? [] : [i + 1]))
  if (omitted.some((n) => !allowed.includes(n))) throw Error("This block cannot be removed.")
  if (change.moves) {
    if (
      omitted.length !== change.removed?.length ||
      omitted.some((n) => !change.removed?.includes(n))
    )
      throw Error("Unreviewed removal.")
  } else if (omitted.length) {
    const unchanged = selected.flatMap((b, i) =>
      omitted.includes(i + 1) ? [] : [{ origin: i + 1, ...disclose(b) }],
    )
    if (
      omitted.length !== 1 ||
      JSON.stringify(after.map((b) => ({ origin: b.origin, ...disclose(b) }))) !==
        JSON.stringify(unchanged)
    )
      throw Error("Only one eligible child can be removed.")
  }
  if (
    !mixed &&
    after.some((b, i) => b.origin === 0 && i > 0 && i < after.length - 1) &&
    !adjacent(source, selected)
  )
    throw Error("Cannot insert a section across protected content.")
  if (
    kept.some((b, i) => i > 0 && b.origin < kept[i - 1]!.origin) &&
    (mixed || !adjacent(source, selected))
  )
    throw Error("Cannot reorder across protected content.")
  if (
    (created.length || after.some((b) => !b.origin)) &&
    paths.some((p) => !acceptsProse(roots, p))
  )
    throw Error("This group does not accept prose.")
  const eol = source.includes("\r\n") ? "\r\n" : "\n"
  const gap = eol + eol
  const raw = (b: ProposedBlock) =>
    b.origin ? render(source, selected[b.origin - 1]!, b) : newBlock(b)
  const patches: { start: number; end: number; text: string }[] = []
  const slots = selected.filter((_, i) => kept.some((b) => b.origin === i + 1))
  const replacements = new Map<SourceBlock, ProposedBlock[]>(selected.map((b) => [b, []]))
  if (mixed) {
    for (const [i, slot] of selected.entries()) {
      const contents = after.filter((b) => b.origin === i + 1 || (!b.origin && b.anchor === i + 1))
      replacements.set(slot, contents)
    }
    if (after.some((b) => !b.origin && (!b.anchor || !selected[b.anchor - 1])))
      throw Error("Choose an insertion anchor.")
  } else {
    let index = 0
    for (const b of after) {
      const slot = slots[Math.min(index, slots.length - 1)] ?? selected[0]!
      replacements.get(slot)!.push(b)
      if (b.origin) index++
    }
  }
  // Fold an incoming edge into a selected edge slot. This also handles simultaneous exchanges.
  const edges = new Map<SourceBlock[], { start: ProposedBlock[]; end: ProposedBlock[] }>()
  for (const [to, group] of incoming) {
    const outside = { start: [] as ProposedBlock[], end: [] as ProposedBlock[] }
    for (const edge of ["start", "end"] as const) {
      const items = group[edge]
      if (!items.length) continue
      const first = edge === "start"
      const node = first ? to[0]! : to.at(-1)!
      const mapped = replacements.get(node)
      if (mapped) {
        if (first) mapped.unshift(...items)
        else mapped.push(...items)
      } else {
        outside[edge] = items
        const at = first ? node.from : node.to
        const text = items.map(raw).join(gap)
        patches.push({ start: at, end: at, text: first ? text + gap : gap + text })
      }
    }
    edges.set(to, outside)
  }
  for (const route of sources) {
    const from = siblings(roots, route)
    if (route.length && from.every((b) => replacements.get(b)?.length === 0))
      throw Error("Keep at least one child in this container.")
    // Remove only the adjacent blank separator, never intervening markup.
    for (let i = 0; i < from.length; i++) {
      const block = from[i]!
      const result = replacements.get(block)
      if (!result) continue
      if (result.length) {
        patches.push({ start: block.from, end: block.to, text: result.map(raw).join(gap) })
        continue
      }
      const prev = from[i - 1]
      let last = block
      while (
        i + 1 < from.length &&
        replacements.get(from[i + 1]!)?.length === 0 &&
        /^\s+$/.test(source.slice(last.to, from[i + 1]!.from))
      )
        last = from[++i]!
      const next = from[i + 1]
      let start = block.from,
        end = last.to
      if (next && /^\s+$/.test(source.slice(end, next.from))) end = next.from
      else if (prev && /^\s+$/.test(source.slice(prev.to, start))) start = prev.to
      patches.push({ start, end, text: "" })
    }
  }
  let candidate = source,
    limit = source.length
  for (const patch of patches.sort((a, b) => b.start - a.start)) {
    if (patch.end > limit) throw Error("Overlapping document edits.")
    candidate = candidate.slice(0, patch.start) + patch.text + candidate.slice(patch.end)
    limit = patch.start
  }
  if (candidate === source) throw Error("No changes.")
  const result = await parse(candidate)
  // Parent run paths change when children move. Check their original shells and descend
  // until a leaf or a whole selected component can be compared to the approved projection.
  const ancestors = new Set<SourceBlock>()
  for (const route of touched) {
    let list = roots
    for (const k of route) {
      const owner = list[k]!
      ancestors.add(owner)
      list = owner.children!
    }
  }
  function matches(original: SourceBlock[], actual: SourceBlock[]): boolean {
    const items = original.flatMap<ProposedBlock | SourceBlock>((b) => replacements.get(b) ?? [b])
    const extra = edges.get(original)
    const wanted = extra ? [...extra.start, ...items, ...extra.end] : items
    return (
      wanted.length === actual.length &&
      wanted.every((b, i) => {
        const now = actual[i]!
        if ("from" in b && ancestors.has(b)) {
          if (!now.children?.length || !b.children?.length) return false
          const shell = (s: string, node: SourceBlock) => [
            s.slice(node.from, node.children![0]!.from).trimEnd(),
            s.slice(node.children!.at(-1)!.to, node.to).trimStart(),
          ]
          return (
            JSON.stringify(shell(source, b)) === JSON.stringify(shell(candidate, now)) &&
            matches(b.children, now.children)
          )
        }
        return JSON.stringify(disclose(b)) === JSON.stringify(disclose(now))
      })
    )
  }
  if (!matches(roots, result.blocks))
    throw Error("This combination changes protected structure or formatting. Choose other steps.")
  return result
}
