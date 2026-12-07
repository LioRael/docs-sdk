import { DocsError } from "./model.js"
import { isSourceAssetPath } from "./source-path.js"
import type { SourceContext } from "./source.js"
import type { ResourceSource } from "./resources.js"

export type ResourceDiscovery = (
  snapshot: Pick<SourceContext, "files" | "read">,
) => readonly ResourceSource[] | Promise<readonly ResourceSource[]>

export function filePattern(pattern: string) {
  const names = new Set<string>()
  let expression = "^"
  for (let i = 0; i < pattern.length;) {
    if (pattern[i] === "{") {
      const match = /^\{([a-zA-Z][\w]*)(:\*\*)?\}/.exec(pattern.slice(i))
      if (!match || names.has(match[1]!))
        throw new DocsError("DOCS_DISCOVERY_PATTERN", "Expected a unique named path capture.", {
          source: pattern,
        })
      names.add(match[1]!)
      expression += "(?<" + match[1] + ">" + (match[2] ? ".+?" : "[^/]+?") + ")"
      i += match[0].length
    } else if (pattern.startsWith("**/", i)) {
      expression += "(?:.*/)?"
      i += 3
    } else if (pattern.startsWith("**", i)) {
      expression += ".*"
      i += 2
    } else if (pattern[i] === "*") {
      expression += "[^/]*"
      i++
    } else {
      expression += pattern[i]!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      i++
    }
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
  if (root !== "." && !isSourceAssetPath(root))
    throw new DocsError("DOCS_DISCOVERY_ROOT", "Expected a relative project directory.", {
      source: options.root,
    })
  const prefix = root === "." ? "" : root + "/"
  const include = filePattern(options.pattern)
  const excluded = (options.exclude ?? []).map(filePattern)
  return (snapshot) =>
    snapshot.files.flatMap((file) => {
      if (!file.startsWith(prefix)) return []
      const path = file.slice(prefix.length)
      const match = include.exec(path)
      if (!match || excluded.some((re) => re.test(path))) return []
      const value = options.map({ file, captures: { ...match.groups } })
      return value ? [value] : []
    })
}
export const discover = {
  files,
  /** Suffix convention such as examples/buttons/basic.react.tsx. */
  convention(root: string, kind = "example"): ResourceDiscovery {
    return files({
      root,
      pattern: "{id:**}.{framework}.*",
      map({ file, captures }) {
        return {
          id: kind + ":" + captures.id,
          context: { framework: captures.framework! },
          source: file,
        }
      },
    })
  },
  /** Metadata is read from the snapshot. Import executable descriptors explicitly in trusted project config. */
  metadata(paths: readonly string[]): ResourceDiscovery {
    return async ({ read }) => {
      const sources: ResourceSource[] = []
      for (const path of paths) {
        const values: unknown = JSON.parse((await read(path)).text)
        if (
          !Array.isArray(values) ||
          values.some(
            (item) =>
              !item ||
              typeof item.id !== "string" ||
              typeof item.source !== "string" ||
              !isSourceAssetPath(item.source) ||
              !item.context ||
              typeof item.context !== "object" ||
              Array.isArray(item.context) ||
              Object.values(item.context).some((value) => typeof value !== "string"),
          )
        )
          throw new DocsError(
            "DOCS_DISCOVERY_METADATA",
            "Expected an array of resource descriptors with ID, context and source.",
            { source: path },
          )
        sources.push(...values)
      }
      return sources
    }
  },
}

const projectResourcePattern =
  /^(.*)\.(template|source|connection|view|collection|component|navigation|context|extension|outline|metadata|og-template|og-renderer|value)\.(ts|mts|js|mjs|json)$/
const scopedSourcePattern = /^(?:(.*)\/)?source\.(?:ts|mts|js|mjs)$/
const scopedTemplatePattern = /^(?:(.*)\/)?template\.(?:ts|json)$/
const scopedNavigationPattern = /^(?:(.*)\/)?navigation\.(?:ts|json)$/
const scopedValuePattern = /^(?:(.*)\/)?value\.(?:ts|json)$/
const scopedMetadataPattern = /^(?:(.*)\/)?metadata\.(?:ts|mts|js|mjs)$/
type ProjectResourceKind =
  | "template"
  | "source"
  | "connection"
  | "view"
  | "collection"
  | "component"
  | "navigation"
  | "context"
  | "extension"
  | "outline"
  | "metadata"
  | "og-template"
  | "og-renderer"
  | "value"

export interface ProjectResourceDiscovery {
  /** Project-relative directories to scan. Defaults to content. */
  roots?: readonly string[]
  /** Project-relative patterns, applied within the selected roots. */
  include?: readonly string[]
  exclude?: readonly string[]
}

const privateDirectories = new Set([
  "dist",
  "node_modules",
  "fixtures",
  "test-results",
  "playwright-report",
])

export function projectResourceFile(file: string, root = "content") {
  const path = file.startsWith(root + "/") ? file.slice(root.length + 1) : file
  const source = scopedSourcePattern.exec(path)
  if (source)
    return {
      file,
      kind: "source" as const,
      id: source[1]?.replace(/^pages(?:\/|$)/, "") || "source",
      directory: true,
    }
  const template = scopedTemplatePattern.exec(path)
  if (template)
    return {
      file,
      kind: "template" as const,
      id: template[1]?.replace(/^pages(?:\/|$)/, "") || "template",
      directory: true,
    }
  const navigation = scopedNavigationPattern.exec(path)
  if (navigation) {
    const scope = navigation[1]?.replace(/^pages(?:\/|$)/, "")
    return {
      file,
      kind: "navigation" as const,
      id: scope ? scope + "/navigation" : "navigation",
      directory: true,
    }
  }
  const value = scopedValuePattern.exec(path)
  if (value) return { file, kind: "value" as const, id: value[1] ?? "", directory: true }
  const metadata = scopedMetadataPattern.exec(path)
  if (metadata) {
    const id = metadata[1]?.replace(/^pages(?:\/|$)/, "") ?? ""
    return { file, kind: "metadata" as const, id, directory: true }
  }
  const match = projectResourcePattern.exec(path)
  if (
    !match ||
    (match[3] === "json" && !["template", "navigation", "outline", "value"].includes(match[2]!))
  )
    return
  const kind = match[2] as ProjectResourceKind
  const parts = match[1]!.split("/")
  if (
    parts[0] === kind + "s" ||
    (kind === "navigation" && parts[0] === "navigation") ||
    parts[0] === "pages"
  )
    parts.shift()
  return { file, kind, id: parts.join("/") }
}

/** Discover project authoring modules from a captured inventory without loading them. */
export function discoverProjectResources(
  files: Iterable<string>,
  options: ProjectResourceDiscovery = {},
) {
  const roots = [...new Set(options.roots ?? ["content"])].sort((a, b) => b.length - a.length)
  for (const root of roots) {
    if (
      !isSourceAssetPath(root) ||
      root.split("/").some((part) => /^[._]/.test(part) || privateDirectories.has(part))
    )
      throw new DocsError(
        "DOCS_DISCOVERY_ROOT",
        "Use a visible, project-relative resource directory.",
        { source: root },
      )
  }
  const include = options.include?.map(filePattern)
  const exclude = options.exclude?.map(filePattern) ?? []
  return [...files].sort().flatMap((file) => {
    const root = roots.find((root) => file.startsWith(root + "/"))
    if (/^value\.(?:ts|json)$/.test(file)) return [projectResourceFile(file)!]
    if (
      !root ||
      !isSourceAssetPath(file) ||
      file.split("/").some((part) => /^[._]/.test(part) || privateDirectories.has(part))
    )
      return []
    if (
      (include && !include.some((pattern) => pattern.test(file))) ||
      exclude.some((pattern) => pattern.test(file))
    )
      return []
    const resource = projectResourceFile(file, root)
    return resource ? [resource] : []
  })
}
