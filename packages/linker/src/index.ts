import { createHash } from "node:crypto"
import semver from "semver"
import { canonicalJson } from "@docs-sdk-dev/reader"
import { resolveModuleImports, type ImportReceipt } from "./imports.js"
import {
  createDocumentationResolver,
  type discoverDocumentation,
  type DiscoveryOptions,
} from "@docs-sdk-dev/reader/node"

export interface IntegrationRecipe {
  intent: string
  guide: string
  examples?: string[]
  requires: Record<string, { version: string; exports?: string[] }>
}

export interface LinkOptions extends DiscoveryOptions {
  /** Installed third-party packages explicitly selected by the host. */
  providers: readonly string[]
  context?: Record<string, string>
}

type Pin = { name: string; version: string; inventoryRevision?: string; imports?: ImportReceipt }
export interface IntegrationLock {
  schemaVersion: 1
  provider: string
  guide: string
  recipeDigest: string
  context: Record<string, string>
  pins: Pin[]
}
export interface DocumentationGap {
  package: string
  reason: string
  wanted?: string
  actual?: string
  export?: string
}

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
function decodeRecipes(raw: unknown, source: string): IntegrationRecipe[] {
  if (raw === undefined) return []
  const invalid = () => new Error(`Invalid docsSdkIntegrations in ${source}`)
  if (!Array.isArray(raw)) throw invalid()
  return raw.map((recipe) => {
    if (
      !object(recipe) ||
      typeof recipe.intent !== "string" ||
      !recipe.intent.trim() ||
      typeof recipe.guide !== "string" ||
      !recipe.guide.trim() ||
      !object(recipe.requires) ||
      !Object.keys(recipe.requires).length
    )
      throw invalid()
    if (
      recipe.examples !== undefined &&
      (!Array.isArray(recipe.examples) ||
        !recipe.examples.every((name) => typeof name === "string" && name.trim()))
    )
      throw invalid()
    const requires: IntegrationRecipe["requires"] = Object.create(null)
    for (const [name, spec] of Object.entries(recipe.requires).sort(([a], [b]) => byName(a, b))) {
      if (
        !object(spec) ||
        typeof spec.version !== "string" ||
        !spec.version.trim() ||
        !semver.validRange(spec.version) ||
        (spec.exports !== undefined &&
          (!Array.isArray(spec.exports) ||
            !spec.exports.every((e) => typeof e === "string" && e.trim())))
      )
        throw invalid()
      requires[name] = {
        version: spec.version,
        ...(spec.exports && { exports: [...new Set<string>(spec.exports)].sort() }),
      }
    }
    return {
      intent: recipe.intent,
      guide: recipe.guide,
      requires,
      ...(recipe.examples?.length && { examples: [...new Set<string>(recipe.examples)] }),
    }
  })
}

type Publication = Extract<Awaited<ReturnType<typeof discoverDocumentation>>, { status: "opened" }>
type Guide = Extract<Awaited<ReturnType<Publication["readExport"]>>, { kind: "markdown" }>
type RecipeExample = {
  content: Extract<Awaited<ReturnType<Publication["readExport"]>>, { status: "exact" }>
  evidence: Awaited<ReturnType<Publication["evidenceFor"]>>
}
export type IntegrationResult =
  | {
      status: "exact"
      guide: Guide
      examples?: RecipeExample[]
      lock: IntegrationLock
      gaps: DocumentationGap[]
    }
  | { status: "ambiguous"; candidates: IntegrationLock[]; gaps: DocumentationGap[] }
  | { status: "no-applicable-guide"; intent: string; gaps: DocumentationGap[] }

/** Resolve only the supplied providers. The caller owns discovery, authorization and persistence. */
export async function resolveIntegration(
  fromDirectory: string,
  intent: string,
  options: LinkOptions,
): Promise<IntegrationResult> {
  const context = Object.fromEntries(
    Object.entries(options.context ?? {}).sort(([a], [b]) => byName(a, b)),
  )
  const gaps: DocumentationGap[] = []
  const resolver = createDocumentationResolver(fromDirectory, options)

  async function pinPublication(doc: Publication): Promise<Pin | undefined> {
    const pin: Pin = { ...doc.software, inventoryRevision: doc.inventoryRevision }
    if (!Object.keys(doc.imports ?? {}).length) return pin
    const imports = await resolveModuleImports(doc, options)
    if (imports.status === "exact") return { ...pin, imports: imports.receipt }
    gaps.push(...imports.gaps)
  }
  async function evaluate(provider: string, recipe: IntegrationRecipe) {
    const pins = new Map<string, Pin>()
    for (const [name, requirement] of Object.entries(recipe.requires)) {
      const pkg = await resolver.find(name)
      if (!pkg || !semver.satisfies(pkg.manifest.version, requirement.version)) {
        gaps.push({
          package: name,
          reason: pkg ? "version-conflict" : "package-missing",
          wanted: requirement.version,
          actual: pkg?.manifest.version,
        })
        return
      }
      const pin: Pin = { name, version: pkg.manifest.version }
      pins.set(name, pin)
      if (requirement.exports?.length) {
        const doc = await resolver.open(name)
        if (doc.status !== "opened") {
          gaps.push({ package: name, reason: doc.status })
          return
        }
        if (doc.software.version !== pin.version) {
          gaps.push({ package: name, reason: "version-conflict" })
          return
        }
        const checked = await pinPublication(doc)
        if (!checked) return
        pins.set(name, checked)
        for (const key of requirement.exports) {
          const value = await doc.readExport(key, context)
          if (value.status !== "exact") {
            gaps.push({ package: name, reason: value.status, export: key })
            return
          }
        }
      }
    }
    const docs = await resolver.open(provider)
    if (docs.status !== "opened") {
      gaps.push({ package: provider, reason: docs.status })
      return
    }
    const guide = await docs.readExport(recipe.guide, context)
    if (guide.status !== "exact") {
      gaps.push({ package: provider, reason: guide.status, export: recipe.guide })
      return
    }
    if (guide.kind !== "markdown") {
      gaps.push({ package: provider, reason: "guide-kind-mismatch", export: recipe.guide })
      return
    }
    const examples: RecipeExample[] = []
    for (const name of recipe.examples ?? []) {
      const content = await docs.readExport(name, context)
      if (content.status !== "exact") {
        gaps.push({ package: provider, export: name, reason: content.status })
        return
      }
      examples.push({ content, evidence: await docs.evidenceFor(name, context) })
    }
    const checked = await pinPublication(docs)
    if (!checked) return
    pins.set(provider, checked)
    const lock: IntegrationLock = {
      schemaVersion: 1,
      provider,
      guide: recipe.guide,
      context,
      recipeDigest: createHash("sha256").update(JSON.stringify(recipe)).digest("hex"),
      pins: [...pins.values()].sort((a, b) => byName(a.name, b.name)),
    }
    return { guide, lock, ...(examples.length && { examples }) }
  }

  const candidates = []
  for (const name of [...new Set(options.providers)].sort()) {
    const installed = await resolver.find(name)
    if (!installed) {
      gaps.push({ package: name, reason: "provider-missing" })
      continue
    }
    const metadata = installed.manifest
    for (const recipe of decodeRecipes(
      "docsSdkIntegrations" in metadata ? metadata.docsSdkIntegrations : undefined,
      name,
    )) {
      if (recipe.intent !== intent) continue
      const candidate = await evaluate(name, recipe)
      if (candidate) candidates.push(candidate)
    }
  }
  if (!candidates.length) return { status: "no-applicable-guide" as const, intent, gaps }
  if (candidates.length > 1)
    return { status: "ambiguous" as const, candidates: candidates.map((c) => c.lock), gaps }
  return { status: "exact" as const, ...candidates[0]!, gaps }
}

/** Compare the JSON round-tripped lock by content, independent of object key order. */
export function compareIntegrationLocks(before: IntegrationLock, after: IntegrationLock) {
  const byPackage = new Map(after.pins.map((pin) => [pin.name, pin]))
  const changes = before.pins.flatMap((pin) => {
    const next = byPackage.get(pin.name)
    byPackage.delete(pin.name)
    return next?.version === pin.version &&
      next.inventoryRevision === pin.inventoryRevision &&
      canonicalJson(next.imports ?? null) === canonicalJson(pin.imports ?? null)
      ? []
      : [{ before: pin, after: next }]
  })
  const contextChanged =
    Object.keys(before.context).length !== Object.keys(after.context).length ||
    Object.entries(before.context).some(([key, value]) => after.context[key] !== value)
  return {
    changed: changes,
    added: [...byPackage.values()],
    contextChanged,
    recipeChanged:
      before.recipeDigest !== after.recipeDigest ||
      before.provider !== after.provider ||
      before.guide !== after.guide,
  }
}

export {
  resolveModuleImports,
  type ImportReceipt,
  type ImportGap,
  type LinkedImports,
} from "./imports.js"
