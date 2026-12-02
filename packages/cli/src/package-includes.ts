import { DocsError, type ResolvePackageInclude } from "@docs-sdk-dev/core"
import { createDocumentationResolver } from "@docs-sdk-dev/reader/node"
import type { DocsConfig } from "./config.js"

/** One compilation opens each explicitly declared local dependency against its consumer-owned pin. */
export function packageIncludes(root: string, allowed: NonNullable<DocsConfig["packageIncludes"]>): ResolvePackageInclude {
  const resolver = createDocumentationResolver(root)
  return async (target, context, source) => {
    const declaration = Object.hasOwn(allowed, target.package) && allowed[target.package]
    const fail = (message: string): never => { throw new DocsError("DOCS_PACKAGE_INCLUDE", message, { source }) }
    if (!declaration || !/^[a-f0-9]{64}$/.test(declaration.inventoryRevision) || !declaration.version)
      return fail("Declare an exact version and inventoryRevision for " + target.package + " in packageIncludes.")
    const result = await resolver.open(target.package)
    if (result.status !== "opened") return fail(target.package + ": " + result.status)
    if (result.inventoryRevision !== declaration.inventoryRevision || result.software.version !== declaration.version)
      return fail("Installed documentation differs from the configured version or inventory pin for " + target.package + ".")
    const item = await result.readExport(target.export, context)
    if (item.status !== "exact") return fail(target.package + "/" + target.export + ": " + item.status)
    if (item.kind !== "markdown") return fail("Include requires a document or section export: " + target.export)
    const origin = target.package + "@" + result.software.version + "/"
    let url: string | undefined
    if (declaration.siteUrl) {
      const base = new URL(declaration.siteUrl)
      if (!["http:", "https:"].includes(base.protocol) || base.username || base.password || base.search || base.hash)
        return fail("Expected an HTTP(S) upstream site URL without credentials, query or fragment.")
      if (!base.pathname.endsWith("/")) base.pathname += "/"
      url = new URL("." + item.route, base).href
    }
    return { markdown: item.value.markdown, url,
      provenance: [{ source: origin + target.export, revision: item.contentSha256 },
        ...item.value.provenance.map(p => ({ ...p, source: origin + p.source }))],
      reference: { project: target.package, inventoryRevision: result.inventoryRevision, entity: item.entity, context: item.identity.dimensions },
      losses: item.losses.map(loss => ({ ...loss, source: origin + loss.source })),
    }
  }
}
