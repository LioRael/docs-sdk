import { posix } from "node:path"
import {
  DocsError,
  isSourceAssetPath,
  readFolderMetadata,
  type PageDiscoveryInput,
  type Provenance,
} from "@docs-sdk-dev/core"
import type { AccessRules } from "@docs-sdk-dev/core/access"
import { record } from "@docs-sdk-dev/reader/content-schema"

const parameter = /^\[([a-z][a-z0-9-]*)\]$/
const segment = /^[a-z0-9][a-z0-9.-]*$/
const suffix = /(?:\.doc\.json|\.[cm]?[jt]sx?|\.mdx?)$/

type Bound = Readonly<Record<string, string>>
export type RouteChoice = {
  key: string
  slug: string
  access?: AccessRules
  provenance?: readonly Provenance[]
}
type Choice = RouteChoice & { parents?: Bound }
export type ReadRouteSource = (file: string, parents: Bound) => Promise<readonly RouteChoice[]>
type RouteLookup = (file: string, parents: Bound) => readonly RouteChoice[]
type Declaration = { source: string } & ({ choices: readonly Choice[] } | { module: string })

function choices(value: unknown, name: string, source: string): Declaration {
  const invalid = () =>
    new DocsError(
      "DOCS_ROUTE_PARAMETERS",
      "Expected a finite list of keys and slugs for [" + name + "].",
      {
        source,
        field: "params." + name,
      },
    )
  if (record(value) && Object.keys(value).length === 1 && typeof value.source === "string") {
    const path = value.source.startsWith("./")
      ? posix.join(posix.dirname(source), value.source)
      : value.source
    if (!isSourceAssetPath(path)) throw invalid()
    return { source, module: path }
  }
  if (!Array.isArray(value)) throw invalid()
  if (value.length > 10000) throw invalid()
  return {
    source,
    choices: (value as readonly unknown[]).map((item) => {
      if (typeof item === "string" && segment.test(item)) return { key: item, slug: item }
      if (
        !record(item) ||
        typeof item.key !== "string" ||
        typeof item.slug !== "string" ||
        !segment.test(item.key) ||
        !segment.test(item.slug) ||
        Object.keys(item).some((key) => !["key", "slug", "parents"].includes(key)) ||
        (item.parents !== undefined &&
          (!record(item.parents) ||
            Object.entries(item.parents).some(
              ([key, value]) =>
                !/^[a-z][a-z0-9-]*$/.test(key) || typeof value !== "string" || !segment.test(value),
            )))
      )
        throw invalid()
      return { key: item.key, slug: item.slug, parents: item.parents as Bound | undefined }
    }),
  }
}

/** Expand captured inputs into the same concrete paths that ordinary pages and folder defaults use. */
export function expandRouteParameters(inputs: readonly PageDiscoveryInput[], load?: RouteLookup) {
  if (!inputs.some(({ path }) => path.includes("["))) return inputs
  const metadata = new Map<string, Map<string, Declaration>>()
  for (const input of inputs) {
    if (!/(?:^|\/)_(?:meta)\.json$/.test(input.path)) continue
    const source = input.source ?? input.path
    const { params } = readFolderMetadata(input.text, source)
    if (params === undefined) continue
    const folder = posix.dirname(input.path)
    if (!record(params))
      throw new DocsError("DOCS_ROUTE_PARAMETERS", "Map route parameter names to finite lists.", {
        source,
      })
    if (metadata.has(folder))
      throw new DocsError(
        "DOCS_ROUTE_PARAMETERS",
        "Multiple route parameter declarations in one folder.",
        { source },
      )
    metadata.set(
      folder,
      new Map(
        Object.entries(params).map(([name, values]) => [name, choices(values, name, source)]),
      ),
    )
  }
  const memo = new Map<string, readonly Choice[]>()
  const output: PageDiscoveryInput[] = []
  let expanded = 0
  let visited = 0
  for (const input of inputs) {
    if (!input.path.includes("[")) {
      output.push(input)
      continue
    }
    const directories = posix.dirname(input.path).split("/")
    const filename = posix.basename(input.path)
    const path = [...directories, filename.replace(suffix, "")]
    const extension = filename.slice(path.at(-1)!.length)
    const source = input.source ?? input.path
    function visit(
      index: number,
      keys: string[],
      slugs: string[],
      bound: Bound,
      access: AccessRules,
      provenance: readonly Provenance[],
    ) {
      if (++visited > 100000)
        throw new DocsError("DOCS_ROUTE_PARAMETERS", "Route enumeration exceeds its work budget.", {
          source,
        })
      if (index === path.length) {
        if (++expanded > 10000)
          throw new DocsError(
            "DOCS_ROUTE_PARAMETERS",
            "This project expands more than 10000 dynamic inputs.",
            { source },
          )
        const concrete = keys.join("/") + extension
        const url = slugs.join("/") + extension
        output.push({
          ...input,
          source,
          path: concrete,
          parameterPath: url,
          routeParameters: bound,
          routeAccess: access,
          routeProvenance: provenance,
        })
        return
      }
      const physical = path[index]!
      const name = parameter.exec(physical)?.[1]
      if (!name) {
        visit(index + 1, [...keys, physical], [...slugs, physical], bound, access, provenance)
        return
      }
      if (Object.hasOwn(bound, name))
        throw new DocsError("DOCS_ROUTE_PARAMETERS", "Repeated route parameter [" + name + "].", {
          source,
        })
      const prefix = path.slice(0, index).join("/")
      const owner = posix.join(prefix, physical)
      const candidates = [metadata.get(owner)?.get(name), metadata.get(prefix)?.get(name)].filter(
        Boolean,
      )
      if (candidates.length > 1)
        throw new DocsError(
          "DOCS_ROUTE_PARAMETERS",
          "More than one declaration for [" + name + "].",
          { source },
        )
      const declaration = candidates[0]
      if (!declaration)
        throw new DocsError(
          "DOCS_ROUTE_PARAMETERS",
          "Declare a finite list for [" + name + "] in _meta.",
          { source },
        )
      const cacheKey = JSON.stringify([owner, Object.entries(bound)])
      let selected = memo.get(cacheKey)
      if (!selected) {
        const uniqueKeys = new Set<string>()
        const uniqueSlugs = new Set<string>()
        if ("module" in declaration && !load)
          throw new DocsError(
            "DOCS_ROUTE_PARAMETERS",
            "The route Source is unavailable in this project snapshot.",
            {
              source: declaration.module,
            },
          )
        const sourceChoices: readonly Choice[] =
          "choices" in declaration ? declaration.choices : load!(declaration.module, bound)
        selected = sourceChoices.filter((choice) => {
          if (
            choice.parents &&
            !Object.entries(choice.parents).every(([key, value]) => {
              if (!Object.hasOwn(bound, key))
                throw new DocsError(
                  "DOCS_ROUTE_PARAMETERS",
                  "Unknown ancestor parameter [" + key + "].",
                  { source: declaration.source },
                )
              return bound[key] === value
            })
          )
            return false
          if (!segment.test(choice.key) || !segment.test(choice.slug))
            throw new DocsError(
              "DOCS_ROUTE_PARAMETERS",
              "A route Source record needs a path-safe ID and slug.",
              { source: declaration.source },
            )
          if (uniqueKeys.has(choice.key) || uniqueSlugs.has(choice.slug))
            throw new DocsError(
              "DOCS_ROUTE_PARAMETERS",
              "Duplicate key or slug for [" + name + "].",
              { source: declaration.source },
            )
          uniqueKeys.add(choice.key)
          uniqueSlugs.add(choice.slug)
          return true
        })
        memo.set(cacheKey, selected)
      }
      for (const choice of selected)
        visit(
          index + 1,
          [...keys, choice.key],
          [...slugs, choice.slug],
          {
            ...bound,
            [name]: choice.key,
          },
          [...access, ...(choice.access ?? [])],
          [...provenance, { source: declaration.source }, ...(choice.provenance ?? [])],
        )
    }
    visit(0, [], [], {}, [], [])
  }
  return output
}

/** Resolve one depth of pending Source queries at a time. Each physical Source and ancestor tuple executes once. */
export async function loadRouteParameters(
  inputs: readonly PageDiscoveryInput[],
  read: ReadRouteSource,
) {
  const resolved = new Map<string, readonly RouteChoice[]>()
  const keyFor = (file: string, parents: Bound) => JSON.stringify([file, parents])
  for (let depth = 0; ; depth++) {
    const pending = new Map<string, { file: string; parents: Bound }>()
    const expanded = expandRouteParameters(inputs, (file, parents) => {
      const key = keyFor(file, parents)
      const choices = resolved.get(key)
      if (choices) return choices
      pending.set(key, { file, parents })
      return []
    })
    if (!pending.size) {
      const lookup: RouteLookup = (file, parents) => resolved.get(keyFor(file, parents)) ?? []
      return { expanded, lookup }
    }
    if (depth >= 32 || resolved.size + pending.size > 10000)
      throw new DocsError(
        "DOCS_ROUTE_PARAMETERS",
        "Route Source enumeration exceeds its depth or query budget.",
      )
    const queries = [...pending]
    for (let offset = 0; offset < queries.length; offset += 8)
      await Promise.all(
        queries.slice(offset, offset + 8).map(async ([key, { file, parents }]) => {
          const choices = await read(file, parents)
          if (choices.length > 10000)
            throw new DocsError(
              "DOCS_ROUTE_PARAMETERS",
              "A route Source returned more than 10000 records.",
              { source: file },
            )
          resolved.set(key, choices)
        }),
      )
  }
}
