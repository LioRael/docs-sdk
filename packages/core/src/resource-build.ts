import { islandPreloadPolicies, type IslandPreload } from "./source-reference.js"
import { DocsError, type Provenance, type ReadSource } from "./model.js"
import { isSourceAssetPath } from "./source-path.js"
import type { JsonValue } from "./content-schema.js"
import type { SourceAsset } from "./source.js"
import { resolveContext, type Context } from "./semantic.js"

export interface BuildInput {
  files?: readonly { path: string; text: string }[]
  /** A semantic variant ID, stable across changes to its source path. */
  key: string
  file: string
  text: string
  context: Context
  source: readonly Provenance[]
  metadata?: Readonly<Record<string, JsonValue>>
}
export interface BuildEntry {
  /** Opt into trusted browser execution. The entry exports mount(IslandMount), the source asset must equal the materialized text. */
  preview?: { markdown: string; source: string; export?: string; preload?: IslandPreload }
  entry: string
  css?: readonly string[]
  assets?: readonly string[]
  /** Ordered transitive static module imports. Omit if the build tool cannot describe the graph. */
  imports?: readonly string[]
}
export interface BuildProfile {
  priority?: number
  id: string
  version: string
  kind: string
  match: Context
  /** Lockfiles, plugin configuration and additional source modules consumed by this build. */
  inputs?: readonly string[]
  runtime?: Readonly<Record<string, string>>
  build(
    group: readonly BuildInput[],
    inputs: ReadonlyMap<string, string>,
  ): Promise<{
    files: readonly SourceAsset[]
    entries: Readonly<Record<string, BuildEntry>>
  }>
}
export function defineBuildProfile(
  base: BuildProfile,
  overrides?: Partial<BuildProfile>,
): BuildProfile {
  return overrides
    ? {
        ...base,
        ...overrides,
        match: { ...base.match, ...overrides.match },
        inputs: [...new Set([...(base.inputs ?? []), ...(overrides.inputs ?? [])])],
        runtime: { ...base.runtime, ...overrides.runtime },
      }
    : base
}
export interface ResourceBundle extends BuildEntry {
  /** Original selected source file, independent of the sorted receipt and emitted asset path. */
  sourceFile?: string
  profile: string
  version: string
  runtime: Readonly<Record<string, string>>
  environment: Provenance[]
}

export function selectBuildProfile(
  profiles: readonly BuildProfile[],
  kind: string,
  context: Context,
) {
  const matches = resolveContext(
    profiles
      .filter((profile) => profile.kind === kind)
      .map((profile) => ({ context: profile.match, priority: profile.priority, profile })),
    context,
  )
  if (matches.status === "ambiguous")
    throw new DocsError(
      "DOCS_BUILD_PROFILE_AMBIGUOUS",
      "Multiple build profiles match this resource variant.",
      { field: kind },
    )
  if (matches.status === "exact") return matches.value.profile
}

export async function buildResourceGroups(
  provider: string,
  groups: Map<BuildProfile, BuildInput[]>,
  read: ReadSource,
) {
  const assets: SourceAsset[] = []
  const bundles = new Map<string, ResourceBundle>()
  for (const [profile, group] of groups) {
    const paths = [...new Set(profile.inputs ?? [])].sort()
    const captured = await Promise.all(paths.map((path) => read(path)))
    const environment = paths.map((source, index) => ({
      source,
      revision: captured[index]!.revision,
    }))
    const output = await profile.build(
      group,
      new Map(paths.map((path, index) => [path, captured[index]!.text])),
    )
    const prefix = "resource-assets/" + provider + "/" + profile.id + "/"
    const files = new Set<string>()
    for (const file of output.files) {
      if (
        !isSourceAssetPath(file.path) ||
        files.has(file.path) ||
        !(file.bytes instanceof Uint8Array)
      )
        throw new DocsError(
          "DOCS_BUILD_PROFILE_OUTPUT",
          "Expected unique relative asset paths and bytes.",
          { source: file.path },
        )
      files.add(file.path)
      assets.push({ path: prefix + file.path, bytes: file.bytes })
    }
    function published(path: string) {
      if (!files.has(path))
        throw new DocsError(
          "DOCS_BUILD_PROFILE_OUTPUT",
          "Build entry references a missing output.",
          { source: path },
        )
      return prefix + path
    }
    if (group.length !== Object.keys(output.entries).length)
      throw new DocsError(
        "DOCS_BUILD_PROFILE_OUTPUT",
        "Expected one entry per compiled resource.",
        { source: profile.id },
      )
    for (const input of group) {
      const entry = output.entries[input.key]
      if (!entry)
        throw new DocsError("DOCS_BUILD_PROFILE_OUTPUT", "The build omitted a resource.", {
          source: input.key,
        })
      if (entry.preview) {
        if (
          entry.preview.preload !== undefined &&
          !islandPreloadPolicies.includes(entry.preview.preload)
        )
          throw new DocsError("DOCS_BUILD_PROFILE_OUTPUT", "Unknown island preload policy.", {
            source: input.file,
          })
        const source = output.files.find((file) => file.path === entry.preview!.source)
        if (
          !entry.preview.markdown?.trim() ||
          !source ||
          new TextDecoder().decode(source.bytes) !== input.text ||
          !/\.m?js$/.test(entry.entry)
        )
          throw new DocsError(
            "DOCS_BUILD_PROFILE_OUTPUT",
            "A preview needs a JavaScript entry, portable text, and the exact materialized source asset.",
            { source: input.file },
          )
      }
      bundles.set(input.key, {
        sourceFile: input.file,
        ...(entry.preview && {
          preview: { ...entry.preview, source: published(entry.preview.source) },
        }),
        profile: profile.id,
        version: profile.version,
        runtime: { ...profile.runtime },
        environment,
        entry: published(entry.entry),
        css: entry.css?.map(published) ?? [],
        assets: entry.assets?.map(published) ?? [],
        ...(entry.imports && {
          imports: [...new Set(entry.imports)]
            .filter((path) => path !== entry.entry)
            .map(published),
        }),
      })
    }
  }
  return { assets, bundles }
}
