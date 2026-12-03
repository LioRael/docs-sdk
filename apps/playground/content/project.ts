import type { ReadSource } from "@docs-sdk-dev/core"
import { registerCollection } from "@docs-sdk-dev/cli"
import { readingDimensions } from "./settings.ts"
import { referenceCollections } from "./reference-collections.ts"
export { contracts, redirects, site } from "./settings.ts"

export const dimensionDeclarations = [
  { owner: { kind: "project" }, definitions: readingDimensions, source: "content/settings.ts" },
]

// Compatibility entry for consumers of the original reference project.
export function collections(read: ReadSource) {
  const { commands, cli, components, releases, hosts, api } = referenceCollections(read)
  return {
    "cli-commands": registerCollection(commands),
    cli: registerCollection(cli),
    components: registerCollection(components),
    releases: registerCollection(releases),
    "reader-hosts": registerCollection(hosts),
    api: registerCollection(api, api.cache),
  }
}
