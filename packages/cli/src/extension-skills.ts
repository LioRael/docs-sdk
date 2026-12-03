import { readFile, realpath, stat } from "node:fs/promises"
import { dirname, isAbsolute, relative, resolve, sep } from "node:path"
import { DocsError, isProviderAssetPath } from "@docs-sdk-dev/core"
import { extensionIdentity } from "@docs-sdk-dev/core/extensions"
import { findInstalledPackage, isSoftwarePackageName } from "@docs-sdk-dev/reader/node"
import { captureExpected, digest, loadProject } from "@docs-sdk-dev/node/internal/project"

export interface ExtensionSkillInput {
  extension?: string
  read?: boolean
  expectedSnapshot?: string
}

/** Read an opted-in, exact-version Markdown resource. Its bytes carry no tools or host permissions. */
export async function extensionSkills(
  root: string,
  { extension, read, expectedSnapshot }: ExtensionSkillInput,
) {
  if (read && !extension)
    throw new DocsError("DOCS_EXTENSION_SKILL", "Choose one enabled extension to read.")
  const snapshot = await captureExpected(root, expectedSnapshot)
  const { registry } = await loadProject(root, snapshot, undefined, undefined, false, {
    declarationsOnly: true,
  })
  const skills = []
  for (const entry of registry?.ordered ?? []) {
    const id = extensionIdentity(entry)
    const declared = entry.skill
    if ((extension && id !== extension) || !declared) continue
    const origin = registry?.origins.get(entry)
    const source = origin && isProviderAssetPath(origin) ? origin : undefined
    const invalid = (message: string) =>
      new DocsError("DOCS_EXTENSION_SKILL", message, { source, field: id })
    if (
      !isSoftwarePackageName(declared.package) ||
      !isProviderAssetPath(declared.path) ||
      !declared.path.endsWith(".md")
    )
      throw invalid(
        "An extension Skill needs an installed package and a package-relative Markdown file.",
      )
    const installed = await findInstalledPackage(
      source ? resolve(root, dirname(source)) : root,
      declared.package,
    )
    if (!installed || installed.manifest.version !== entry.version)
      throw invalid("Install the exact package version declared by the enabled extension.")
    const selected = await realpath(resolve(installed.directory, declared.path)).catch(
      () => undefined,
    )
    const child = selected && relative(installed.directory, selected)
    if (!child || isAbsolute(child) || child === ".." || child.startsWith(".." + sep))
      throw invalid("The Skill must exist inside its installed package.")
    const info = await stat(selected!)
    if (!info.isFile() || info.size > 64 * 1024)
      throw invalid("The Skill must be a Markdown file of at most 64 KiB.")
    const bytes = read ? await readFile(selected!) : undefined
    skills.push({
      extension: id,
      package: declared.package,
      version: entry.version,
      path: declared.path,
      tasks: declared.tasks,
      source,
      trust: "third-party-reference",
      ...(bytes && { markdown: bytes.toString("utf8"), revision: digest(bytes) }),
    })
  }
  return {
    status: extension && !skills.length ? "not-found" : "exact",
    snapshot: snapshot.revision,
    skills,
  }
}
