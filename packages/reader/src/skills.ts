import type { openPinnedReader } from "./document-reader.js"
import { DocsError } from "./model.js"

type Publication = Awaited<ReturnType<typeof openPinnedReader>>

function skillFiles(publication: Publication, name: string) {
  const prefix = "delivery/skills/" + name + "/"
  const delivery = publication.manifest.projections?.deliveries?.find(
    (item) => item.id === "skills",
  )
  const files = new Map<string, string>()
  for (const path of delivery?.files ?? []) {
    if (path.startsWith(prefix))
      files.set(path.slice(prefix.length), publication.artifact(path).sha256)
  }
  if (files.size && !files.has("SKILL.md"))
    throw new DocsError("DOCS_SKILL_INVALID", "The published skill has no instructions.", {
      source: name,
    })
  return files
}

/** Compare two pinned releases with a local installation. The caller owns file access and update decisions. */
export async function reviewSkillUpdate(
  name: string,
  before: Publication,
  after: Publication,
  installed: {
    /** Return undefined for a missing file; propagate other read failures. */
    read(path: string): Promise<Uint8Array | undefined>
    sha256(bytes: Uint8Array): string | Promise<string>
  },
) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name))
    throw new DocsError("DOCS_SKILL_INVALID", "Expected a skill name.", { source: name })
  const original = skillFiles(before, name)
  const candidate = skillFiles(after, name)
  if (!original.size && !candidate.size)
    throw new DocsError("DOCS_SKILL_INVALID", "Neither pinned publication contains this skill.", {
      source: name,
    })
  const changes = []
  for (const file of [...new Set([...original.keys(), ...candidate.keys()])].sort()) {
    const bytes = await installed.read(file)
    const local = bytes === undefined ? undefined : await installed.sha256(bytes)
    const base = original.get(file),
      next = candidate.get(file)
    const action =
      local === next
        ? "current"
        : local !== base
          ? "local-change"
          : next === undefined
            ? "remove"
            : base === undefined
              ? "add"
              : "update"
    changes.push({ file, action, base, local, next })
  }
  return {
    name,
    baseline: before.projectionCatalog().inventoryRevision,
    candidate: after.projectionCatalog().inventoryRevision,
    changes,
    hasLocalChanges: changes.some((row) => row.action === "local-change"),
  }
}
