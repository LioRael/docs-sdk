import { inlineSource } from "@docs-sdk-dev/core/sources"
import { defineSource } from "@docs-sdk-dev/core/sources"
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { DocsError, inlineCode, type EntityInput } from "@docs-sdk-dev/core"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import { parse } from "smol-toml"

type Convention = string | boolean | number
interface Target {
  language: string
  runtime: string
  catalog: string
  when: Record<string, Convention>
}
interface Release {
  version: string
  reference: string
  targets: Target[]
}
interface Module {
  namespace: string
  name: string
  root: string
  description: string
}

function readDirectory(text: string, source: string) {
  function fail(key: string, message: string): never {
    throw new DocsError("DOCS_CODE_MODULE_DIRECTORY", `${key}: ${message}`, { source })
  }
  function table(value: unknown, key: string): Record<string, unknown> {
    if (typeof value !== "object" || value === null || Array.isArray(value))
      fail(key, "Expected a TOML table.")
    const prototype: unknown = Object.getPrototypeOf(value)
    if (prototype !== null && prototype !== Object.prototype) fail(key, "Expected a TOML table.")
    return Object.fromEntries(Object.entries(value))
  }
  function list(value: unknown, key: string, maximum: number): unknown[] {
    if (!Array.isArray(value) || value.length === 0 || value.length > maximum)
      fail(key, `Expected 1 to ${maximum} entries.`)
    return value
  }
  function string(value: unknown, key: string) {
    if (typeof value !== "string" || !value.trim()) fail(key, "Expected nonempty text.")
    return value
  }
  function identifier(value: unknown, key: string) {
    const name = string(value, key)
    if (!/^[a-z0-9_-]{1,64}$/i.test(name)) fail(key, "Expected a Code identifier.")
    return name
  }
  function convention(value: unknown, key: string): Convention {
    if (
      typeof value === "string" ||
      typeof value === "boolean" ||
      (typeof value === "number" && Number.isFinite(value))
    )
      return value
    return fail(key, "Expected a scalar project convention.")
  }
  function target(input: unknown, key: string): Target {
    const { language, runtime, catalog, when } = table(input, key)
    const conditions = when === undefined ? {} : table(when, key + ".when")
    return {
      language: identifier(language, key + ".language"),
      runtime: identifier(runtime, key + ".runtime"),
      catalog: string(catalog, key + ".catalog"),
      when: Object.fromEntries(
        Object.entries(conditions).map(([name, value]) => [
          name,
          convention(value, key + ".when." + name),
        ]),
      ),
    }
  }
  let input: Record<string, unknown>
  try {
    input = parse(text)
  } catch {
    fail("directory", "Invalid TOML.")
  }
  if (input.schema_version !== 1)
    fail("schema_version", "Expected a version 1 Code module directory.")
  const namespace = identifier(input.namespace, "namespace")
  const modules = Object.entries(table(input.modules, "modules"))
  if (modules.length === 0 || modules.length > 128) fail("modules", "Expected 1 to 128 modules.")
  return modules.map(([name, value]) => {
    const key = "modules." + name
    const { root, description, releases } = table(value, key)
    const module: Module = {
      namespace,
      name: identifier(name, key),
      root: identifier(root, key + ".root"),
      description: string(description, key + ".description"),
    }
    const versions = new Set<string>()
    const facts: Release[] = list(releases, key + ".releases", 128).map((value, position) => {
      const field = `${key}.releases[${position}]`
      const row = table(value, field)
      const version = string(row.version, field + ".version")
      if (versions.has(version)) fail(field + ".version", `Duplicate release ${version}.`)
      versions.add(version)
      return {
        version,
        reference: string(row.reference, field + ".reference"),
        targets: list(row.targets, field + ".targets", 32).map((item, index) =>
          target(item, `${field}.targets[${index}]`),
        ),
      }
    })
    return { module, releases: facts }
  })
}

function documentId(name: string) {
  if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) return name
  return (
    "module." +
    Array.from(new TextEncoder().encode(name), (byte) => byte.toString(16).padStart(2, "0")).join(
      "",
    )
  )
}

function plain(text: string) {
  return text.replace(/\s+/g, " ").replace(/[\\`*_\[\]<>&~]/g, "\\$&")
}

export function codeModuleCatalog({ scope, source }: { scope: string; source: string }) {
  const provider = defineSource({
    sourceId: scope,
    implementationRevision: JSON.stringify([1, scope, source]),
    inputs: [source],
    cache: { version: "1", inputs: "context" },
    async load({ read }) {
      const file = await read(source)
      const entities: EntityInput[] = []
      for (const { module, releases } of readDirectory(file.text, source)) {
        const path = module.namespace + "/" + module.name
        const key = "modules." + module.name
        const provenance = (symbol: string) => [
          { source, symbol, revision: file.revision, git: file.git },
        ]
        const releaseIds = releases.map(
          (release) => "code-release:" + path + "#" + encodeURIComponent(release.version),
        )
        entities.push({
          id: "code-module:" + path,
          type: "code-module",
          data: module,
          provenance: provenance(key),
          relations: releaseIds.map((target, order) => ({ type: "contains", target, order })),
        })
        for (const [index, release] of releases.entries()) {
          entities.push({
            id: releaseIds[index]!,
            type: "code-release",
            data: release,
            provenance: provenance(`${key}.releases[${index}]`),
          })
        }
      }
      return { facts: entities }
    },
  })

  const template = defineTemplate<{
    module: Module
    releases: { id: string; data: Release }[]
    entity: string
  }>({
    id: scope,
    source,
    sections: [
      {
        id: "usage",
        title: "Use with Lenso Code",
        build({ data: { module, entity } }) {
          const { name, root, description } = module
          return {
            source,
            derivedFrom: [entity],
            markdown: [
              plain(description),
              `Root module ${inlineCode(root)}.`,
              "With the Code extension and module directory configured, search for the module and preview the plan before adding it.",
              [
                "```sh",
                `lenso code search -- ${name}`,
                `lenso code preview -- ${name}`,
                "```",
              ].join("\n"),
              "After reviewing the plan, add the module with Code. Preview updates against your owned source before applying them.",
              [
                "```sh",
                `lenso code add -- ${name}`,
                `lenso code preview --refresh -- ${name}`,
                `lenso code update -- ${name}`,
                "```",
              ].join("\n"),
            ].join("\n\n"),
          }
        },
      },
      {
        id: "releases",
        title: "Releases and targets",
        build({ data: { releases } }) {
          return {
            source,
            derivedFrom: releases.map((release) => release.id),
            markdown: releases
              .map(({ data }) =>
                [
                  `### ${inlineCode(data.version)}`,
                  "",
                  `Source reference ${inlineCode(data.reference)}.`,
                  "",
                  ...data.targets.map(({ language, runtime, catalog, when }) => {
                    const conditions = Object.entries(when)
                      .map(([key, value]) => inlineCode(`${key} = ${JSON.stringify(value)}`))
                      .join(", ")
                    return `- ${inlineCode(language)} / ${inlineCode(runtime)} uses ${inlineCode(catalog)}. ${conditions ? "Requires " + conditions + "." : "Default target."}`
                  }),
                ].join("\n"),
              )
              .join("\n\n"),
          }
        },
      },
    ],
  })

  function reference() {
    return defineCollection({
      id: scope,
      scope,
      template,
      from: inlineSource(async ({ readSource }) => {
        const { facts = [] } = await readSource!(provider)
        const byId = new Map(facts.map((entity) => [entity.id, entity]))
        return facts
          .filter((entity) => entity.type === "code-module")
          .map((entity) => {
            // These types come from this recipe's Source, after validating the directory.
            const module = entity.data as Module
            const releases = (entity.relations ?? [])
              .filter((edge) => edge.type === "contains")
              .map((edge) => ({
                id: edge.target,
                data: byId.get(edge.target)!.data as Release,
              }))
            return {
              id: documentId(module.name),
              title: `@${module.namespace}/${module.name}`,
              description: module.description,
              source,
              data: { module, releases, entity: entity.id },
            }
          })
      }),
    })
  }

  return { source: provider, reference }
}
