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
const editionValue = /^[a-zA-Z0-9][a-zA-Z0-9.-]*$/
const suffix = /(?:\.doc\.json|\.[cm]?[jt]sx?|\.mdx?)$/

type Bound = Readonly<Record<string, string>>
export type RouteChoice = {
  key: string
  slug: string
  access?: AccessRules
  parameters?: unknown
  provenance?: readonly Provenance[]
}
type Choice = RouteChoice & { parents?: Bound }
export type ReadRouteSource = (file: string, parents: Bound) => Promise<readonly RouteChoice[]>
type RouteLookup = (file: string, parents: Bound) => readonly RouteChoice[]
/** A parameter declaration maps the parameter to a dimension, enumerates its values, or both. Route tuples may enumerate instead. */
type Declaration = {
  source: string
  dimension?: string
  choices?: readonly Choice[]
  module?: string
}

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
  const dimension = record(value) ? value.dimension : undefined
  if (dimension !== undefined && (typeof dimension !== "string" || !segment.test(dimension)))
    throw invalid()
  if (
    record(value) &&
    typeof value.source === "string" &&
    Object.keys(value).every((key) => key === "source" || key === "dimension")
  ) {
    const path = value.source.startsWith("./")
      ? posix.join(posix.dirname(source), value.source)
      : value.source
    if (!isSourceAssetPath(path)) throw invalid()
    return { source, module: path, dimension }
  }
  if (record(value) && typeof dimension === "string" && Object.keys(value).length === 1)
    return { source, dimension }
  if (
    record(value) &&
    typeof dimension === "string" &&
    Object.keys(value).every((key) => key === "values" || key === "dimension")
  )
    value = value.values
  if (!Array.isArray(value)) throw invalid()
  if (value.length > 10000) throw invalid()
  return {
    source,
    dimension,
    choices: (value as readonly unknown[]).map((item) => {
      if (typeof item === "string" && segment.test(item)) return { key: item, slug: item }
      if (
        !record(item) ||
        typeof item.key !== "string" ||
        typeof item.slug !== "string" ||
        !(dimension ? editionValue : segment).test(item.key) ||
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

type BoundChoices = Readonly<Record<string, Pick<RouteChoice, "key" | "slug">>>

function routeTuple(
  parameters: unknown,
  names: readonly string[],
  source: string,
  editions: ReadonlySet<string>,
): BoundChoices {
  const invalid = () =>
    new DocsError(
      "DOCS_ROUTE_PARAMETERS",
      "A route tuple must define path-safe keys and slugs for " + names.join(", ") + ".",
      { source, field: "data.params" },
    )
  if (!record(parameters) || Object.keys(parameters).length !== names.length) throw invalid()
  return Object.fromEntries(
    names.map((name) => {
      const choice = parameters[name]
      const key = editions.has(name) ? editionValue : segment
      if (typeof choice === "string" && segment.test(choice))
        return [name, { key: choice, slug: choice }]
      if (
        !record(choice) ||
        Object.keys(choice).length !== 2 ||
        typeof choice.key !== "string" ||
        typeof choice.slug !== "string" ||
        !key.test(choice.key) ||
        !segment.test(choice.slug)
      )
        throw invalid()
      return [name, { key: choice.key, slug: choice.slug }]
    }),
  )
}

/** Expand captured inputs into the same concrete paths that ordinary pages and folder defaults use. */
export function expandRouteParameters(inputs: readonly PageDiscoveryInput[], load?: RouteLookup) {
  if (!inputs.some(({ path }) => path.includes("["))) return inputs
  const metadata = new Map<string, Map<string, Declaration>>()
  const tupleSources = new Map<string, { source: string; module: string }>()
  for (const input of inputs) {
    if (!/(?:^|\/)_(?:meta)\.json$/.test(input.path)) continue
    const source = input.source ?? input.path
    const { params, routeTuples } = readFolderMetadata(input.text, source)
    const folder = posix.dirname(input.path)
    if (routeTuples !== undefined) {
      const declaration = choices(routeTuples, "routeTuples", source)
      if (!declaration.module || declaration.dimension || tupleSources.has(folder))
        throw new DocsError(
          "DOCS_ROUTE_PARAMETERS",
          "Declare one Source for the leaf route tuples.",
          {
            source,
            field: "routeTuples",
          },
        )
      tupleSources.set(folder, { source, module: declaration.module })
    }
    if (params === undefined) continue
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
  const tuples = new Map<string, readonly RouteChoice[]>()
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
      editions: Bound,
      access: AccessRules,
      provenance: readonly Provenance[],
      tuple?: BoundChoices,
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
          ...(Object.keys(editions).length && { routeDimensions: editions }),
          routeAccess: access,
          routeProvenance: provenance,
        })
        return
      }
      const physical = path[index]!
      const name = parameter.exec(physical)?.[1]
      if (!name) {
        visit(
          index + 1,
          [...keys, physical],
          [...slugs, physical],
          bound,
          editions,
          access,
          provenance,
          tuple,
        )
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
      const dimension = declaration?.dimension
      if (dimension && Object.hasOwn(editions, dimension))
        throw new DocsError(
          "DOCS_ROUTE_PARAMETERS",
          "Multiple parameters bind the same dimension.",
          {
            source: declaration.source,
            field: "params." + name,
          },
        )
      // An edition parameter selects a variant of the same document, so it never forms part of the document path.
      const descend = (
        choice: Pick<RouteChoice, "key" | "slug">,
        nextAccess: AccessRules,
        nextProvenance: readonly Provenance[],
      ) =>
        visit(
          index + 1,
          dimension
            ? index === path.length - 1
              ? [...keys, "index"]
              : keys
            : [...keys, choice.key],
          [...slugs, choice.slug],
          { ...bound, [name]: choice.key },
          dimension ? { ...editions, [dimension]: choice.key } : editions,
          nextAccess,
          nextProvenance,
          tuple,
        )
      if (tuple) {
        descend(tuple[name]!, access, provenance)
        return
      }
      if (!declaration?.choices && !declaration?.module)
        throw new DocsError(
          "DOCS_ROUTE_PARAMETERS",
          "Declare a finite list for [" + name + "] in _meta, or route tuples in its leaf folder.",
          { source: declaration?.source ?? source },
        )
      const cacheKey = JSON.stringify([owner, Object.entries(bound)])
      let selected = memo.get(cacheKey)
      if (!selected) {
        const uniqueKeys = new Set<string>()
        const uniqueSlugs = new Set<string>()
        if (!declaration.choices && !load)
          throw new DocsError(
            "DOCS_ROUTE_PARAMETERS",
            "The route Source is unavailable in this project snapshot.",
            {
              source: declaration.module,
            },
          )
        const sourceChoices: readonly Choice[] =
          declaration.choices ?? load!(declaration.module!, bound)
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
          if (!(dimension ? editionValue : segment).test(choice.key) || !segment.test(choice.slug))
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
        descend(
          choice,
          [...access, ...(choice.access ?? [])],
          [...provenance, { source: declaration.source }, ...(choice.provenance ?? [])],
        )
    }
    const leaf = directories
      .map((_, index) => tupleSources.get(directories.slice(0, index + 1).join("/")))
      .filter((declaration) => declaration !== undefined)
    if (leaf.length > 1)
      throw new DocsError(
        "DOCS_ROUTE_PARAMETERS",
        "Multiple leaf Source declarations own this route.",
        { source },
      )
    const declaration = leaf[0]
    if (!declaration) {
      visit(0, [], [], {}, {}, [], [])
      continue
    }
    if (!load)
      throw new DocsError(
        "DOCS_ROUTE_PARAMETERS",
        "The route Source is unavailable in this snapshot.",
        {
          source: declaration.module,
        },
      )
    let supplied = tuples.get(declaration.module)
    if (!supplied) {
      supplied = load(declaration.module, {})
      tuples.set(declaration.module, supplied)
    }
    const names = path.flatMap((part) => parameter.exec(part)?.[1] ?? [])
    if (new Set(names).size !== names.length)
      throw new DocsError("DOCS_ROUTE_PARAMETERS", "Repeated route parameter in a leaf tuple.", {
        source,
      })
    const editionNames = new Set<string>()
    for (const [index, segment] of path.entries()) {
      const name = parameter.exec(segment)?.[1]
      if (!name) continue
      const parent = path.slice(0, index).join("/")
      const separate =
        metadata.get(parent)?.get(name) ?? metadata.get(posix.join(parent, segment))?.get(name)
      if (separate?.choices || separate?.module)
        throw new DocsError(
          "DOCS_ROUTE_PARAMETERS",
          "Route tuples already enumerate [" +
            name +
            "]. Its parameter declaration may only map it to a dimension.",
          { source: separate.source, field: "params." + name },
        )
      if (separate?.dimension) editionNames.add(name)
    }
    const keysSeen = new Set<string>()
    const slugsSeen = new Set<string>()
    for (const item of supplied) {
      const tuple = routeTuple(item.parameters, names, declaration.module, editionNames)
      const keysIdentity = JSON.stringify(names.map((name) => tuple[name]!.key))
      const slugsIdentity = JSON.stringify(names.map((name) => tuple[name]!.slug))
      if (keysSeen.has(keysIdentity) || slugsSeen.has(slugsIdentity))
        throw new DocsError(
          "DOCS_ROUTE_PARAMETERS",
          "Duplicate key or slug combination in route tuples.",
          {
            source: declaration.module,
          },
        )
      keysSeen.add(keysIdentity)
      slugsSeen.add(slugsIdentity)
      visit(
        0,
        [],
        [],
        {},
        {},
        item.access ?? [],
        [{ source: declaration.source }, ...(item.provenance ?? [])],
        tuple,
      )
    }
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
