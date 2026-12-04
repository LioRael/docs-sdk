import { skillPublication } from "./skill-publication.js"
import { DocsError, type Identity } from "@docs-sdk-dev/core"
import { type Manifest } from "@docs-sdk-dev/reader"
import { webMcp } from "./webmcp-publication.js"

type StandardTarget = "web" | "markdown" | "semantic" | "search"

/** Trusted adapters run inside the configured build host. The publisher writes their returned files under `delivery/<id>/`. */
export interface DeliveryAdapter {
  id: string
  version: string
  requires: readonly StandardTarget[]
  deliver(
    manifest: Readonly<Manifest>,
    host: {
      package?: { name: string; version: string }
      markdown(document: Identity, section?: string): string | undefined
    },
  ): Promise<Readonly<Record<string, string | Uint8Array>>>
}
export interface PublicationConfig {
  targets: readonly (StandardTarget | DeliveryAdapter)[]
  access?: import("@docs-sdk-dev/core/access").AccessRule
}
export const publish = {
  web: () => "web" as const,
  markdown: () => "markdown" as const,
  semantic: () => "semantic" as const,
  search: () => "search" as const,
  skills: skillPublication,
  webMcp,
  custom: (adapter: DeliveryAdapter) => adapter,
}
export function definePublication(config: PublicationConfig): PublicationConfig {
  publicationTargets(config)
  return config
}

export function publicationTargets(config?: PublicationConfig) {
  const known = ["web", "markdown", "semantic", "search"] as const
  const targets = new Set<StandardTarget>(["markdown", "semantic"])
  const custom = new Map<string, DeliveryAdapter>()
  const invalid = () =>
    new DocsError(
      "DOCS_PUBLICATION_INVALID",
      "Expected a nonempty list of publication targets and unique versioned delivery adapters.",
      { field: "publication.targets" },
    )
  if (config !== undefined && !config?.targets?.length) throw invalid()
  for (const item of config?.targets ?? known) {
    if (typeof item === "string") {
      if (!known.includes(item)) throw invalid()
      targets.add(item)
    } else {
      if (
        !item ||
        typeof item.id !== "string" ||
        !/^[a-z][a-z0-9-]*$/.test(item.id) ||
        custom.has(item.id) ||
        typeof item.version !== "string" ||
        !item.version.trim() ||
        typeof item.deliver !== "function" ||
        !Array.isArray(item.requires) ||
        !item.requires.every((key) => known.includes(key))
      )
        throw invalid()
      custom.set(item.id, item)
      for (const key of item.requires) targets.add(key)
    }
  }
  if (targets.has("web")) targets.add("search")
  return { targets, custom }
}
