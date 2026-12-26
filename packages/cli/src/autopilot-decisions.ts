import { join } from "node:path"
import { canonicalJson } from "@docs-sdk-dev/core"
import { record } from "@docs-sdk-dev/reader/content-schema"
import {
  addedOptionalParameter,
  createSource,
  currentRefactorBytes,
  replaceSource,
  withSourceLock,
  type AutopilotReference,
  type AutopilotCodeChange,
} from "@docs-sdk-dev/node/internal/authoring"
import { digest } from "@docs-sdk-dev/node/internal/project"
import {
  editable,
  invalid,
  optionalBytes,
  readConfig,
  runDirectory,
  stale,
} from "./autopilot-config.js"
import { codeRoot, facts } from "./autopilot-git.js"
import { mentionPattern, referenceIndex } from "./autopilot-references.js"
import { showRun } from "./autopilot-store.js"

async function decisions(root: string) {
  const file = join(await runDirectory(root), "decisions.json")
  const bytes = await optionalBytes(file)
  const data: unknown = bytes ? JSON.parse(bytes.toString("utf8")) : {}
  const valid = (value: unknown) => typeof value === "string" && /^[a-f0-9]{64}$/.test(value)
  if (!record(data) || !Object.entries(data).every(([key, value]) => valid(key) && valid(value)))
    invalid("Invalid local review decisions.")
  return { file, bytes, data }
}

function key(file: string, change: AutopilotCodeChange) {
  return digest(canonicalJson([file, change.repository, change.file, change.kind, change.name]))
}

// Re-read only the enrolled source pairs from this immutable run. Never resolve
// a browser-supplied path, execute project code or mutate a saved report.
async function resolveReferences(
  root: string,
  review: string,
  only?: number,
  signal?: AbortSignal,
) {
  const run = await showRun(root, review)
  const { config, revision } = await readConfig(root)
  const saved = await decisions(root)
  const references: AutopilotReference[] = []
  const outdated: number[] = []
  const files = new Map<string, ReturnType<typeof facts>>()
  const pages = new Map<string, { revision: string; index: ReturnType<typeof referenceIndex> }>()
  const roots = new Map<string, Awaited<ReturnType<typeof codeRoot>>>()
  let selected: string | undefined

  async function resolve(finding: number, file: string, change: AutopilotCodeChange) {
    if (run.configRevision !== revision || run.mode !== config.mode || !editable(config, file))
      return
    let directory: string | undefined
    for (const comparison of run.comparisons) {
      if (!comparison.files.includes(change.file)) continue
      const repo = comparison.repository
      if (!roots.has(repo)) roots.set(repo, await codeRoot(root, repo, config))
      const resolved = roots.get(repo)!
      if (resolved.relativePath === change.repository) {
        directory = resolved.cwd
        break
      }
    }
    if (!directory) return
    const path = join(directory, change.file)
    if (!files.has(path))
      files.set(
        path,
        facts(change.file, (await currentRefactorBytes(directory, change.file, "authoring")) ?? ""),
      )
    const current = files.get(path)!.get(change.kind + ":" + change.name)
    // Truncated or stale declarations cannot prove what was reviewed.
    if (current?.value !== change.after || change.after?.length === 2048) return
    if (!pages.has(file)) {
      const source = await currentRefactorBytes(root, file, "authoring")
      if (!source) return
      pages.set(file, { revision: digest(source), index: referenceIndex(file, source) })
    }
    const page = pages.get(file)!
    const mentions = page.index?.(mentionPattern(change))
    if (!mentions?.locations.length) return
    const id = key(file, change)
    // Exclude timestamps, reports, line shifts and unrelated blocks. A change
    // to either signature or any reviewed passage reopens just this edition.
    const fingerprint = digest(
      canonicalJson([id, change.before, change.after ?? null, mentions.excerpts]),
    )
    const parameter = addedOptionalParameter(change)
    selected = id
    return {
      finding,
      line: current?.line ?? change.line,
      revision: page.revision,
      fingerprint,
      confirmed: saved.data[id] === fingerprint,
      locations: mentions.locations,
      ...(parameter && { parameter }),
    }
  }
  for (const [index, item] of run.findings.entries()) {
    if (only !== undefined && index !== only) continue
    signal?.throwIfAborted()
    if (
      item.kind !== "reference" ||
      item.severity !== "warning" ||
      !item.file ||
      item.change === undefined
    )
      continue
    const change = run.changes[item.change]
    if (!change?.before) continue
    const entry = await resolve(index, item.file, change)
    if (entry) references.push(entry)
    else outdated.push(index)
  }
  return { references, outdated, saved, selected }
}

export async function reviewReferences(root: string, review: string, signal?: AbortSignal) {
  const { references, outdated } = await resolveReferences(root, review, undefined, signal)
  return { references, outdated }
}

export function acknowledgeReference(
  root: string,
  input: { review: string; finding: number; fingerprint: string; undo?: boolean },
) {
  return withSourceLock(root, async () => {
    const { references, saved, selected } = await resolveReferences(
      root,
      input.review,
      input.finding,
    )
    const reference = references[0]
    if (!selected || !reference || reference.fingerprint !== input.fingerprint)
      stale("The code or the referenced passage changed. Check the current page again.")
    const confirmed = !input.undo
    if (reference.confirmed !== confirmed) {
      if (confirmed) saved.data[selected] = reference.fingerprint
      else delete saved.data[selected]
      const next = canonicalJson(saved.data) + "\n"
      if (saved.bytes) await replaceSource(saved.file, "decisions.json", digest(saved.bytes), next)
      else await createSource(saved.file, next)
    }
    return { finding: input.finding, confirmed }
  })
}
