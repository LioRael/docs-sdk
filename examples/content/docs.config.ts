import { defineSource, inlineSource } from "@docs-sdk-dev/core/sources"
import { apiReference } from "@docs-sdk-dev/openapi"
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { type Contract, type EntityInput } from "@docs-sdk-dev/core"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import { projectContent } from "@docs-sdk-dev/core/content"
import { helpContributions, helpReader, signInView } from "./src/help.js"

const openApiDownload = "downloads/sessions.openapi.json"

// Run the default Site against this example with docs build --root examples/content.
const help = defineSource({
  sourceId: "help",
  implementationRevision: "2",
  inputs: [
    "content/sources/sessions.openapi.json",
    "content/sources/auth/en.md",
    "content/sources/auth/zh.md",
    "content/sources/help.json",
  ],
  cache: { version: "1", inputs: "context" },
  async load({ read }) {
    const spec = await read("content/sources/sessions.openapi.json")
    return {
      facts: await helpContributions(undefined, read),
      assets: [{ path: openApiDownload, bytes: new TextEncoder().encode(spec.text) }],
    }
  },
})

export const sources = [
  help,
  defineSource({
    sourceId: "support-directory",
    implementationRevision: "1",
    inputs: ["content/sources/related-help.json"],
    cache: { version: "1", inputs: "context" },
    async load({ read }) {
      const source = "content/sources/related-help.json"
      const file = await read(source)
      const entries = JSON.parse(file.text) as {
        operation: string
        article: string
        locale: string
      }[]
      return {
        facts: [],
        relations: entries.map((row) => ({
          source: row.operation,
          type: "references",
          target: row.article,
          context: { locale: row.locale },
          provenance: [{ source, revision: file.revision }],
        })),
      }
    },
  }),
]
// Each help instruction must cite the API it describes, in the section-to-API direction.
export const contractRules: Contract[] = [
  {
    id: "help-cites-api",
    appliesTo: "section",
    severity: "error",
    description: "Help instructions cite an API fact they were derived from.",
    check({ entity, variant }, graph) {
      if (!entity.id.endsWith("#instructions")) return null
      return graph
        .relations(entity.id, { type: "derivedFrom", context: variant.context })
        .some((edge) => graph.entity(edge.target)?.type === "api")
        ? null
        : "The instructions need an outgoing derivedFrom edge to an API."
    },
  },
]

const collections = (() => {
  function fragment(
    facts: readonly EntityInput[],
    placement: "guide" | "api-reference",
    locale: string,
  ) {
    const view = signInView(helpReader(facts), placement, locale)
    return {
      markdown: projectContent(view.content).markdown,
      losses: view.content.losses,
      derivedFrom: view.dependencies.map((dep) => dep.entity),
    }
  }
  const template = defineTemplate<{ locale: string; facts: readonly EntityInput[] }>({
    id: "help",
    source: "docs.config.ts",
    sections: [
      {
        id: "instructions",
        build: ({ data }) => fragment(data.facts, "guide", data.locale),
      },
    ],
  })
  const locales = ["en", "zh"]
  const references = locales.map((locale) => {
    const collection = apiReference({
      id: "sessions-" + locale,
      scope: "api",
      spec: "content/sources/sessions.openapi.json",
      entityScope: "sessions",
      context: { locale },
    })
    type Operation = Awaited<ReturnType<typeof collection.from.load>>["records"][number]["data"]
    return {
      ...collection,
      template: {
        ...collection.template,
        sections: [
          ...collection.template.sections,
          {
            id: "authentication",
            title: locale === "en" ? "Authentication" : "身份验证",
            build: ({ data }: { data: Operation & { facts: readonly EntityInput[] } }) =>
              fragment(data.facts, "api-reference", locale),
          },
          {
            id: "schema-download",
            title: "OpenAPI",
            build: () => ({
              markdown: `[${locale === "en" ? "Download OpenAPI" : "下载 OpenAPI"}](/${openApiDownload})`,
            }),
          },
        ],
      },
      from: inlineSource(async ({ readSource }) => {
        if (!readSource) throw Error("Expected a Source capture.")
        const { records } = await readSource(collection.from, { scope: collection.scope })
        const { facts = [] } = await readSource(help)
        return records.flatMap((entry) =>
          entry.replace === undefined
            ? [{ ...entry, entities: [], data: { ...entry.data, facts } }]
            : [],
        )
      }),
    }
  })
  return [
    defineCollection({
      id: "guide",
      scope: "guide",
      template,
      from: inlineSource(async ({ readSource }) => {
        const { facts = [] } = await readSource!(help)
        return locales.map((locale) => ({
          id: "help",
          title: locale === "en" ? "Sign in" : "登录",
          dimensions: { locale },
          data: { locale, facts },
        }))
      }),
    }),
    ...references,
  ]
})()

export default { sources, contractRules, collections }
