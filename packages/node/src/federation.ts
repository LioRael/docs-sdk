import { dirname, join, posix } from "node:path"
import { canonicalJson, DocsError, type PageInput } from "@docs-sdk-dev/core"
import { discoverDocumentation, type OpenDocumentModule } from "@docs-sdk-dev/reader/node"
import type { ModuleMount } from "@docs-sdk-dev/core/authoring"
import type { DocsConfig } from "./config.js"
import { digest, type Snapshot } from "./project.js"

const segment = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/
const invalid = (source: string, message: string) =>
  new DocsError("DOCS_FEDERATION_INVALID", message, { source })

/** A workspace package owns its configuration and publishes independently. Only its versioned exports enter the host. */
export async function discoverFederation(
  root: string,
  snapshot: Snapshot,
  declarations: NonNullable<DocsConfig["modules"]>,
) {
  const pages: PageInput[] = []
  const inputs = new Map<string, { text: string; revision: string }>()
  const packages = new Map<
    string,
    {
      module: OpenDocumentModule
      siteUrl?: string
      dimensions?: ModuleMount["dimensions"]
      manifest: string
      revision: string
    }
  >()
  const routes = new Set<string>()
  const placements = new Map<string, string[]>()
  async function mount(
    name: string,
    from: string,
    manifest: string,
    revision: string,
    config: ModuleMount,
    captured?: { version: string; inventoryRevision: string },
  ) {
    if (packages.has(name)) throw invalid(manifest, "Duplicate package mount: " + name)
    const module = await discoverDocumentation(from, name)
    if (module.status !== "opened") throw invalid(manifest, name + ": " + module.status)
    if (
      (captured &&
        (captured.version !== module.software.version ||
          captured.inventoryRevision !== module.inventoryRevision)) ||
      (config.version && config.version !== module.software.version) ||
      (config.inventoryRevision && config.inventoryRevision !== module.inventoryRevision)
    )
      throw invalid(manifest, "Installed module differs from the host pin for " + name)
    const checked = new Set<string>()
    async function checkImports(context: Record<string, string>) {
      if (module.status !== "opened" || !Object.keys(module.imports ?? {}).length) return
      const key = canonicalJson(context)
      if (checked.has(key)) return
      const { resolveModuleImports } = await import("@docs-sdk-dev/linker")
      const imports = await resolveModuleImports(module, { context })
      if (imports.status !== "exact")
        throw invalid(
          manifest,
          name + ": " + imports.gaps.map((item) => item.alias + " " + item.reason).join(", "),
        )
      checked.add(key)
    }
    packages.set(name, {
      module,
      siteUrl: config.siteUrl,
      dimensions: config.dimensions,
      manifest,
      revision,
    })
    const scope = config.scope ?? name.replace(/^@/, "")
    if (scope.split("/").some((part) => !segment.test(part)))
      throw invalid(manifest, "Supply a valid scope for " + name)
    const names =
      config.exports ??
      Object.fromEntries(
        Object.entries(module.exports)
          .filter(([, ref]) => !("entity" in ref))
          .map(([key]) => [key, key]),
      )
    for (const [exported, id] of Object.entries(names)) {
      const target = Object.hasOwn(module.exports, exported) && module.exports[exported]
      if (!target || "entity" in target || !segment.test(id))
        throw invalid(manifest, "Expected a document export and a valid page ID: " + exported)
      for (const context of await module.exportContexts(exported)) {
        await checkImports(context)
        const dimensions = Object.fromEntries(
          Object.entries(context).map(([key, value]) => [config.dimensions?.[key] ?? key, value]),
        )
        if (Object.keys(dimensions).length !== Object.keys(context).length)
          throw invalid(manifest, "Two upstream dimensions map to the same host dimension.")
        const key = canonicalJson([scope, id, dimensions])
        if (routes.has(key)) throw invalid(manifest, "Conflicting mounted document " + key)
        routes.add(key)
        const item = await module.readExport(exported, context)
        if (item.status !== "exact" || item.kind !== "markdown")
          throw invalid(manifest, "Unreadable export " + exported)
        const file = "@workspace/" + digest(key) + ".mdx"
        if (!target.section) {
          const route = canonicalJson([name, item.route])
          const placementsForRoute = placements.get(route) ?? []
          placementsForRoute.push(file)
          placements.set(route, placementsForRoute)
        }
        const xml = (value: string) =>
          value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;")
        const text = '<Include package="' + xml(name) + '" export="' + xml(exported) + '" />'
        inputs.set(file, {
          text,
          revision: digest(canonicalJson([module.inventoryRevision, exported, dimensions])),
        })
        pages.push({
          scope,
          id,
          dimensions,
          file,
          text,
          title: item.value.title ?? exported,
          meta: {
            module: name,
            version: module.software.version,
            export: exported,
            inventoryRevision: module.inventoryRevision,
          },
        })
      }
    }
  }
  for (const entry of declarations) {
    if ("package" in entry) {
      if (!entry.version || !entry.inventoryRevision)
        throw invalid("docs.config.ts", "Pin the installed module version and inventory.")
      await mount(
        entry.package,
        root,
        "docs.config.ts",
        snapshot.files.get("docs.config.ts")?.revision ?? "",
        entry,
      )
      continue
    }
    const found = new Set<string>()
    for (const [manifest, file] of snapshot.files) {
      if (
        !manifest.endsWith("/package.json") ||
        !posix.matchesGlob(posix.dirname(manifest), entry.workspace)
      )
        continue
      const pkg = JSON.parse(file.text) as {
        name?: unknown
        version: string
        docsSdk?: { inventoryRevision: string }
      }
      if (!pkg.docsSdk) continue
      if (typeof pkg.name !== "string") throw invalid(manifest, "Expected a package name.")
      found.add(pkg.name)
      await mount(
        pkg.name,
        join(root, dirname(manifest)),
        manifest,
        file.revision,
        entry.mounts?.[pkg.name] ?? {},
        { version: pkg.version, inventoryRevision: pkg.docsSdk.inventoryRevision },
      )
    }
    for (const name of Object.keys(entry.mounts ?? {}))
      if (!found.has(name))
        throw invalid("docs.config.ts", "Missing declared workspace module " + name)
  }
  return { pages, inputs, packages, placements }
}
