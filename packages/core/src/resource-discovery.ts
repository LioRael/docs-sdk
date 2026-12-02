import { DocsError } from "./model.js"
import { isProviderAssetPath, type ProviderDiscovery } from "./providers.js"
import type { ResourceSource } from "./resources.js"

export type ResourceDiscovery = (snapshot: ProviderDiscovery) => readonly ResourceSource[] | Promise<readonly ResourceSource[]>

export function filePattern(pattern: string) {
  const names = new Set<string>()
  let expression = "^"
  for (let i = 0; i < pattern.length;) {
    if (pattern[i] === "{") {
      const match = /^\{([a-zA-Z][\w]*)(:\*\*)?\}/.exec(pattern.slice(i))
      if (!match || names.has(match[1]!)) throw new DocsError("DOCS_DISCOVERY_PATTERN", "Expected a unique named path capture.", { source: pattern })
      names.add(match[1]!)
      expression += "(?<" + match[1] + ">" + (match[2] ? ".+?" : "[^/]+?") + ")"
      i += match[0].length
    } else if (pattern.startsWith("**/", i)) { expression += "(?:.*/)?"; i += 3 }
    else if (pattern.startsWith("**", i)) { expression += ".*"; i += 2 }
    else if (pattern[i] === "*") { expression += "[^/]*"; i++ }
    else { expression += pattern[i]!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); i++ }
  }
  return new RegExp(expression + "$", "u")
}

export interface ResourceFilePattern {
  root: string
  pattern: string
  exclude?: readonly string[]
  map(input: { file: string; captures: Record<string, string> }): ResourceSource | undefined
}
function files(options: ResourceFilePattern): ResourceDiscovery {
  const root = options.root.replace(/^\.\//, "").replace(/\/$/, "")
  if (root !== "." && !isProviderAssetPath(root)) throw new DocsError("DOCS_DISCOVERY_ROOT", "Expected a relative project directory.", { source: options.root })
  const prefix = root === "." ? "" : root + "/"
  const include = filePattern(options.pattern)
  const excluded = (options.exclude ?? []).map(filePattern)
  return snapshot => snapshot.files.flatMap(file => {
    if (!file.startsWith(prefix)) return []
    const path = file.slice(prefix.length)
    const match = include.exec(path)
    if (!match || excluded.some(re => re.test(path))) return []
    const value = options.map({ file, captures: { ...match.groups } })
    return value ? [value] : []
  })
}
export const discover = {
  files,
  /** Suffix convention such as examples/buttons/basic.react.tsx. */
  convention(root: string, kind = "example"): ResourceDiscovery {
    return files({ root, pattern: "{id:**}.{framework}.*", map({ file, captures }) {
      return { id: kind + ":" + captures.id, context: { framework: captures.framework! }, source: file }
    } })
  },
  /** Metadata is read from the snapshot. Import executable descriptors explicitly in trusted project config. */
  metadata(paths: readonly string[]): ResourceDiscovery {
    return async ({ read }) => {
      const sources: ResourceSource[] = []
      for (const path of paths) {
        const values: unknown = JSON.parse((await read(path)).text)
        if (!Array.isArray(values) || values.some(item => !item || typeof item.id !== "string" ||
          typeof item.source !== "string" || !isProviderAssetPath(item.source) || !item.context || typeof item.context !== "object" ||
          Array.isArray(item.context) || Object.values(item.context).some(value => typeof value !== "string")))
          throw new DocsError("DOCS_DISCOVERY_METADATA", "Expected an array of resource descriptors with ID, context and source.", { source: path })
        sources.push(...values)
      }
      return sources
    }
  },
}
