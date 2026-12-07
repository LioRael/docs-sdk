import { canonicalJson, DocsError } from "@docs-sdk-dev/core"
import { record } from "@docs-sdk-dev/reader/content-schema"
import { digest } from "./digest.js"
import { currentRefactorBytes, readRefactorJournal, writeRefactor } from "./refactor-write.js"
import { checkPackageBindings } from "./registry-source.js"
import { registryActivationHeader } from "./snapshot-inputs.js"
import { withSourceLock } from "./source-write.js"
import { loadRegistryTemplate } from "./template-registry.js"

const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })

function readJson(text: string) {
  try {
    return JSON.parse(text) as unknown
  } catch {
    return undefined
  }
}

function conflict(file: string, message: string) {
  return new DocsError("DOCS_WRITE_CONFLICT", message, { source: file })
}

/** Convert an existing pin in place, preserving the owned file and its resource identity. */
async function detach(root: string, file: string, before: string) {
  if (file.startsWith("content/.docs-sdk-registry/") && file.endsWith(".package.json")) {
    await checkPackageBindings(root, new Map([[file, before]]))
    return null
  }
  if (before.startsWith(registryActivationHeader)) {
    // Enforce the old catalog, dependency and byte pins before handing future updates to npm.
    await checkPackageBindings(root, new Map([[file, before]]))
    return before.slice(before.indexOf("*/", registryActivationHeader.length) + 2).trimStart()
  }
  if (file.endsWith(".json")) {
    const data = readJson(before)
    if (record(data) && record(data.registry) && data.definition !== undefined) {
      if (digest(canonicalJson(data.definition)) !== data.registry.revision)
        throw conflict(file, "The template definition differs from its Registry pin.")
      await loadRegistryTemplate(root, before, file)
      return JSON.stringify(data.definition, null, 2) + "\n"
    }
  }
  const leading = /^\/\* docs-sdk (.+) \*\/\n/.exec(before)
  const trailing = /\n<!-- docs-sdk ([^\n]+) -->\n$/.exec(before)
  const marker = leading ?? trailing
  if (marker) {
    const pin = readJson(marker[1]!)
    const content = leading ? before.slice(marker[0].length) : before.slice(0, marker.index)
    if (
      !record(pin) ||
      typeof pin.package !== "string" ||
      typeof pin.name !== "string" ||
      typeof pin.version !== "string" ||
      pin.revision !== digest(content)
    )
      throw conflict(file, "The copied source differs from its Registry pin.")
    return content
  }
  throw conflict(file, "Expected a legacy copied resource, template or package binding.")
}

const reviewFor = (file: string, before: string, after: string | null) =>
  digest(canonicalJson(["registry-migrate", file, before, after]))

export async function migrateRegistryPin(root: string, file: string, review?: string) {
  async function run() {
    const encoded = await currentRefactorBytes(root, file, "registry", "base64")
    let before: string | null
    try {
      before = encoded === null ? null : decoder.decode(Buffer.from(encoded, "base64"))
    } catch {
      throw conflict(file, "Expected a pinned Registry resource in UTF-8.")
    }
    if (review) {
      const journal = await readRefactorJournal(root, review)
      const prior = journal?.files[0]
      if (
        journal?.state !== "reverted" &&
        (journal?.operation === undefined || journal.operation === "registry.migrate") &&
        journal?.files.length === 1 &&
        prior?.file === file &&
        prior.before !== null &&
        prior.after === before &&
        reviewFor(file, prior.before, before) === review
      )
        return { file, before: prior.before, after: before, review, status: "already-current" }
    }
    if (before === null) throw conflict(file, "The pinned Registry resource does not exist.")
    const after = await detach(root, file, before)
    const candidate = reviewFor(file, before, after)
    if (!review) return { file, before, after, review: candidate, status: "preview" }
    if (review !== candidate)
      throw new DocsError("DOCS_PLAN_STALE", "Registry migration changed after review.", {
        source: file,
      })
    await writeRefactor(
      root,
      {
        review,
        snapshot: digest(before),
        operation: "registry.migrate",
        files: [{ file, before, after }],
      },
      false,
      { scope: "registry", resumePending: true },
    )
    return { file, before, after, review, status: "applied" }
  }
  return review ? withSourceLock(root, run) : run()
}
