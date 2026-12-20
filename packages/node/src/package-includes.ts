import {
  canonicalJson,
  DocsError,
  type SemanticEntity,
  type ResolvePackageInclude,
} from "@docs-sdk-dev/core"
import { createDocumentationResolver } from "@docs-sdk-dev/reader/node"
import type { DocsConfig } from "./config.js"

/** One compilation opens each explicitly declared local dependency against its consumer-owned pin. */
export function packageIncludes(
  root: string,
  allowed: NonNullable<DocsConfig["packageIncludes"]>,
  federation?: Awaited<ReturnType<typeof import("./federation.js").discoverFederation>>,
  routes?: ReadonlyMap<string, string>,
) {
  const resolver = createDocumentationResolver(root)
  async function open(name: string, source: string) {
    const mounted = federation?.packages.get(name)
    const declaration = Object.hasOwn(allowed, name)
      ? allowed[name]
      : mounted && {
          inventoryRevision: mounted.module.inventoryRevision,
          version: mounted.module.software.version,
          siteUrl: mounted.siteUrl,
        }
    const fail = (message: string): never => {
      throw new DocsError("DOCS_PACKAGE_INCLUDE", message, { source })
    }
    if (
      !declaration ||
      !/^[a-f0-9]{64}$/.test(declaration.inventoryRevision) ||
      !declaration.version
    )
      return fail(
        "Declare an exact version and inventoryRevision for " + name + " in packageIncludes.",
      )
    const result = mounted?.module ?? (await resolver.open(name))
    if (result.status !== "opened") return fail(name + ": " + result.status)
    if (
      result.inventoryRevision !== declaration.inventoryRevision ||
      result.software.version !== declaration.version
    )
      return fail(
        "Installed documentation differs from the configured version or inventory pin for " +
          name +
          ".",
      )
    return { result, declaration, mounted, fail }
  }
  async function loadFacts() {
    const imports = new Map<string, SemanticEntity>()
    for (const [name, policy] of Object.entries(allowed)) {
      if (policy.facts === undefined) continue
      if (
        !Array.isArray(policy.facts) ||
        !policy.facts.every((fact) => typeof fact === "string" && fact.length)
      )
        throw new DocsError(
          "DOCS_PACKAGE_INCLUDE",
          "List the public entity export names in facts.",
          { source: "docs.config.ts" },
        )
      if (!policy.facts.length) continue
      const { result, fail, mounted } = await open(name, "docs.config.ts")
      for (const exported of policy.facts) {
        const ref = Object.hasOwn(result.exports, exported) && result.exports[exported]
        if (!ref || !("entity" in ref))
          return fail("Expected a public entity export: " + name + "/" + exported)
        if (imports.has(ref.entity)) return fail("Conflicting imported fact: " + ref.entity)
        const entity: SemanticEntity = {
          id: ref.entity,
          type: ref.entity.split(":")[0]!,
          variants: [],
        }
        for (const context of await result.exportContexts(exported)) {
          const item = await result.readExport(exported, context)
          if (
            item.status !== "exact" ||
            item.kind !== "entity" ||
            canonicalJson(item.value.context) !== canonicalJson(context)
          )
            return fail("Cannot read the exact published variant of " + name + "/" + exported)
          const dimensions = Object.fromEntries(
            Object.entries(context).map(([key, value]) => [
              mounted?.dimensions?.[key] ?? key,
              value,
            ]),
          )
          if (Object.keys(dimensions).length !== Object.keys(context).length)
            return fail("Conflicting context mapping for " + exported)
          const origin = name + "@" + result.software.version + "/"
          entity.variants.push({
            ...item.value,
            context: dimensions,
            externalReferences: [
              {
                project: name,
                inventoryRevision: result.inventoryRevision,
                entity: ref.entity,
                context,
              },
            ],
            provenance: [
              { source: origin + exported, revision: item.value.revision },
              ...item.value.provenance.map((p) => ({ ...p, source: origin + p.source })),
            ],
          })
        }
        if (!entity.variants.length)
          return fail("No published variant for " + name + "/" + exported)
        imports.set(entity.id, entity)
      }
    }
    return imports
  }
  const include: ResolvePackageInclude = async (target, context, source) => {
    const { result, declaration, mounted, fail } = await open(target.package, source)
    const upstreamContext = { ...context }
    for (const [upstream, host] of Object.entries(mounted?.dimensions ?? {})) {
      delete upstreamContext[upstream]
      if (context[host] !== undefined) upstreamContext[upstream] = context[host]!
    }
    const item = await result.readExport(target.export, upstreamContext)
    if (item.status !== "exact")
      return fail(target.package + "/" + target.export + ": " + item.status)
    if (item.kind !== "markdown")
      return fail("Include requires a document or section export: " + target.export)
    for (const [name, value] of Object.entries(target.dimensions ?? {})) {
      const mappedNames = Object.entries(mounted?.dimensions ?? {})
        .filter(([, host]) => host === name)
        .map(([upstream]) => upstream)
      const upstream = mappedNames.length ? mappedNames : [name]
      if (upstream.some((axis) => item.identity.dimensions[axis] !== value))
        throw new DocsError(
          "DOCS_CONTENT_REFERENCE",
          "Package Include did not resolve an export explicitly declaring " +
            name +
            "=" +
            value +
            ".",
          { source, line: target.line },
        )
    }
    const component = await result.readComponent(target.export, upstreamContext)
    const origin = target.package + "@" + result.software.version + "/"
    let url: string | undefined
    if (declaration.siteUrl) {
      const base = new URL(declaration.siteUrl)
      if (
        !["http:", "https:"].includes(base.protocol) ||
        base.username ||
        base.password ||
        base.search ||
        base.hash
      )
        return fail("Expected an HTTP(S) upstream site URL without credentials, query or fragment.")
      if (!base.pathname.endsWith("/")) base.pathname += "/"
      url = new URL("." + item.route, base).href
    }
    const upstreamRoute = item.route
    function mountLink(href: string) {
      const address = new URL(href, new URL(upstreamRoute, "https://docs.invalid"))
      if (address.origin !== "https://docs.invalid") return
      const files = federation?.placements.get(canonicalJson([target.package, address.pathname]))
      const destination = files?.length === 1 && routes?.get(files[0]!)
      if (destination) return destination + address.search + address.hash
    }
    return {
      markdown: item.value.markdown,
      ...(component && { component }),
      url,
      ...(mounted && { mountLink }),
      provenance: [
        ...(mounted ? [{ source: mounted.manifest, revision: mounted.revision }] : []),
        { source: origin + target.export, revision: component?.sha256 ?? item.contentSha256 },
        ...item.value.provenance.map((p) => ({ ...p, source: origin + p.source })),
      ],
      references: [
        {
          project: target.package,
          inventoryRevision: result.inventoryRevision,
          entity: item.entity,
          context: item.identity.dimensions,
        },
      ],
      losses: item.losses.map((loss) => ({ ...loss, source: origin + loss.source })),
    }
  }
  return { include, loadFacts }
}
