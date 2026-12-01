import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import semver from "semver"
import { discoverDocumentation, findInstalledPackage } from "@docs-sdk-dev/reader/node"

export interface IntegrationRecipe {
  intent: string
  guide: string
  requires: Record<string, { version: string; exports?: string[] }>
}

export interface LinkOptions {
  /** Installed third-party packages explicitly selected by the host. */
  providers: readonly string[]
  context?: Record<string, string>
  remoteBases?: string[]
}

type Pin = { name: string; version: string; inventoryRevision?: string }
export interface IntegrationLock {
  schemaVersion: 1
  provider: string
  guide: string
  recipeDigest: string
  context: Record<string, string>
  pins: Pin[]
}
export interface DocumentationGap { package: string; reason: string; wanted?: string; actual?: string; export?: string }

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
const byName = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0
function decodeRecipes(raw: unknown, source: string): IntegrationRecipe[] {
  if (raw === undefined) return []
  const invalid = () => new Error(`Invalid docsSdkIntegrations in ${source}`)
  if (!Array.isArray(raw)) throw invalid()
  return raw.map(recipe => {
    if (!object(recipe) || typeof recipe.intent !== "string" || !recipe.intent.trim()
      || typeof recipe.guide !== "string" || !recipe.guide.trim() || !object(recipe.requires)
      || !Object.keys(recipe.requires).length) throw invalid()
    const requires: IntegrationRecipe["requires"] = Object.create(null)
    for (const [name, spec] of Object.entries(recipe.requires).sort(([a], [b]) => byName(a, b))) {
      if (!object(spec) || typeof spec.version !== "string" || !spec.version.trim() || !semver.validRange(spec.version)
        || (spec.exports !== undefined && (!Array.isArray(spec.exports) || !spec.exports.every(e => typeof e === "string" && e.trim()))))
        throw invalid()
      requires[name] = { version: spec.version, ...(spec.exports && { exports: [...new Set<string>(spec.exports)].sort() }) }
    }
    return { intent: recipe.intent, guide: recipe.guide, requires }
  })
}

type Publication = Extract<Awaited<ReturnType<typeof discoverDocumentation>>, { status: "opened" }>
type Guide = Extract<Awaited<ReturnType<Publication["readExport"]>>, { kind: "markdown" }>
export type IntegrationResult =
  | { status: "exact"; guide: Guide; lock: IntegrationLock; gaps: DocumentationGap[] }
  | { status: "ambiguous"; candidates: IntegrationLock[]; gaps: DocumentationGap[] }
  | { status: "no-applicable-guide"; intent: string; gaps: DocumentationGap[] }

/** Resolve only the supplied providers. The caller owns discovery, authorization and persistence. */
export async function resolveIntegration(fromDirectory: string, intent: string, options: LinkOptions): Promise<IntegrationResult> {
  const context = Object.fromEntries(Object.entries(options.context ?? {}).sort(([a], [b]) => byName(a, b)))
  const gaps: DocumentationGap[] = []
  const cache = new Map<string, ReturnType<typeof discoverDocumentation>>()
  function publication(name: string) {
    const existing = cache.get(name)
    if (existing) return existing
    const result = discoverDocumentation(fromDirectory, name, { remoteBases: options.remoteBases })
    cache.set(name, result)
    return result
  }

  async function evaluate(provider: string, recipe: IntegrationRecipe) {
    const pins = new Map<string, Pin>()
    for (const [name, requirement] of Object.entries(recipe.requires)) {
      const pkg = await findInstalledPackage(fromDirectory, name)
      if (!pkg || !semver.satisfies(pkg.manifest.version, requirement.version)) {
        gaps.push({ package: name, reason: pkg ? "version-conflict" : "package-missing",
          wanted: requirement.version, actual: pkg?.manifest.version })
        return
      }
      const pin: Pin = { name, version: pkg.manifest.version }
      pins.set(name, pin)
      if (requirement.exports?.length) {
        const doc = await publication(name)
        if (doc.status !== "opened") { gaps.push({ package: name, reason: doc.status }); return }
        if (doc.software.version !== pin.version) { gaps.push({ package: name, reason: "version-conflict" }); return }
        pin.inventoryRevision = doc.inventoryRevision
        for (const key of requirement.exports) {
          const value = await doc.readExport(key, context)
          if (value.status !== "exact") { gaps.push({ package: name, reason: value.status, export: key }); return }
        }
      }
    }
    const docs = await publication(provider)
    if (docs.status !== "opened") { gaps.push({ package: provider, reason: docs.status }); return }
    const guide = await docs.readExport(recipe.guide, context)
    if (guide.status !== "exact") { gaps.push({ package: provider, reason: guide.status, export: recipe.guide }); return }
    if (guide.kind !== "markdown") { gaps.push({ package: provider, reason: "guide-kind-mismatch", export: recipe.guide }); return }
    pins.set(provider, { name: provider, version: docs.software.version, inventoryRevision: docs.inventoryRevision })
    const lock: IntegrationLock = { schemaVersion: 1, provider, guide: recipe.guide, context,
      recipeDigest: createHash("sha256").update(JSON.stringify(recipe)).digest("hex"),
      pins: [...pins.values()].sort((a, b) => byName(a.name, b.name)) }
    return { guide, lock }
  }

  const candidates = []
  for (const name of [...new Set(options.providers)].sort()) {
    const installed = await findInstalledPackage(fromDirectory, name)
    if (!installed) { gaps.push({ package: name, reason: "provider-missing" }); continue }
    const metadata = JSON.parse(await readFile(join(installed.directory, "package.json"), "utf8"))
    for (const recipe of decodeRecipes(metadata.docsSdkIntegrations, name)) {
      if (recipe.intent !== intent) continue
      const candidate = await evaluate(name, recipe)
      if (candidate) candidates.push(candidate)
    }
  }
  if (!candidates.length) return { status: "no-applicable-guide" as const, intent, gaps }
  if (candidates.length > 1) return { status: "ambiguous" as const, candidates: candidates.map(c => c.lock), gaps }
  return { status: "exact" as const, ...candidates[0]!, gaps }
}

/** Compare the JSON round-tripped lock by content, independent of object key order. */
export function compareIntegrationLocks(before: IntegrationLock, after: IntegrationLock) {
  const byPackage = new Map(after.pins.map(pin => [pin.name, pin]))
  const changes = before.pins.flatMap(pin => {
    const next = byPackage.get(pin.name)
    byPackage.delete(pin.name)
    return next?.version === pin.version && next.inventoryRevision === pin.inventoryRevision ? [] : [{ before: pin, after: next }]
  })
  const contextChanged = Object.keys(before.context).length !== Object.keys(after.context).length ||
    Object.entries(before.context).some(([key, value]) => after.context[key] !== value)
  return { changed: changes, added: [...byPackage.values()], contextChanged,
    recipeChanged: before.recipeDigest !== after.recipeDigest || before.provider !== after.provider || before.guide !== after.guide }
}
