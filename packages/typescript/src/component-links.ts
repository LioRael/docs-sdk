import { DocsError } from "@docs-sdk-dev/core"
import { storybook, type SourceContext } from "@docs-sdk-dev/core/sources"
import type { ComponentDocsOptions } from "./component-docs.js"

export interface ComponentStory {
  id: string
  title: string
  href: string
  source: string
  example?: string
}
export interface RegistryItem {
  name: string
  dependencies: readonly string[]
  registryDependencies: readonly string[]
  files: readonly string[]
  install?: string
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value)
}

export async function related(ctx: SourceContext, options: ComponentDocsOptions) {
  const stories = new Map<string, ComponentStory[]>()
  if (options.storybook) {
    const missing = new Set(Object.keys(options.storybook.examples ?? {}))
    const source = storybook({ index: options.storybook.index })
    const base = URL.parse(options.storybook.url)
    if (!base || base.username || base.password || !["http:", "https:"].includes(base.protocol))
      throw new DocsError("DOCS_STORYBOOK_URL", "Expected an HTTP(S) Storybook URL.")
    const result = await (ctx.readSource?.(source, { scope: ctx.scope }) ?? source.load(ctx))
    for (const { data } of result.records) {
      if (!data?.componentPath) continue
      if (data.type === "story") missing.delete(data.id)
      const path = data.componentPath.replace(/^\.\//, "")
      const links = stories.get(path) ?? []
      const url = new URL(base)
      url.searchParams.set("path", "/" + data.type + "/" + data.id)
      links.push({
        id: data.id,
        title: data.name,
        href: url.href,
        source: data.importPath,
        example:
          data.type === "story" && Object.hasOwn(options.storybook.examples ?? {}, data.id)
            ? options.storybook.examples?.[data.id]
            : undefined,
      })
      stories.set(path, links)
    }
    if (missing.size)
      throw new DocsError(
        "DOCS_STORYBOOK_ENTRY",
        "Expected a story with componentPath for " + [...missing].join(", ") + ".",
        { source: options.storybook.index },
      )
  }
  const registry = new Map<string, RegistryItem>()
  const registryPath =
    typeof options.registry === "object" ? options.registry.index : options.registry
  if (registryPath) {
    const invalid = () =>
      new DocsError(
        "DOCS_SOURCE_INVALID",
        "Expected shadcn registry items with names and file paths.",
        { source: registryPath },
      )
    const strings = (value: unknown): string[] => {
      if (value === undefined) return []
      if (!Array.isArray(value)) throw invalid()
      return value.map((item: unknown) => {
        if (typeof item !== "string" || !item.trim()) throw invalid()
        return item
      })
    }
    const directory =
      typeof options.registry === "object" ? URL.parse(options.registry.url) : undefined
    if (
      directory !== undefined &&
      (!directory ||
        directory.protocol !== "https:" ||
        directory.username ||
        directory.password ||
        directory.search ||
        directory.hash ||
        !/^https:\/\/[a-zA-Z0-9.\-:/_%~]+$/.test(directory.href))
    )
      throw new DocsError(
        "DOCS_SOURCE_INVALID",
        "Expected an HTTPS directory for published registry JSON.",
        { source: registryPath },
      )
    let input: unknown
    try {
      input = JSON.parse((await ctx.read(registryPath)).text)
    } catch (error) {
      if (error instanceof SyntaxError) throw invalid()
      throw error
    }
    if (!object(input) || !Array.isArray(input.items)) throw invalid()
    for (const item of input.items) {
      if (
        !object(item) ||
        !item.name ||
        typeof item.name !== "string" ||
        !Array.isArray(item.files)
      )
        throw invalid()
      const files = item.files.map((file: unknown) => {
        if (!object(file) || typeof file.path !== "string" || !file.path) throw invalid()
        return file.path.replace(/^\.\//, "")
      })
      const entry: RegistryItem = {
        name: item.name,
        files,
        dependencies: strings(item.dependencies),
        registryDependencies: strings(item.registryDependencies),
      }
      if (directory && /^[A-Za-z0-9_-]+$/.test(item.name))
        entry.install =
          "npx shadcn add " + directory.href.replace(/\/$/, "") + "/" + item.name + ".json"
      for (const path of files) {
        if (registry.has(path) && registry.get(path) !== entry)
          throw new DocsError("DOCS_SOURCE_CONFLICT", "Multiple registry items own " + path, {
            source: registryPath,
          })
        registry.set(path, entry)
      }
    }
  }
  return { registry, registryPath, stories }
}
