import { apiReference } from "@docs-sdk-dev/openapi"
import { registerCollection } from "@docs-sdk-dev/cli"
import {
  defineCollection,
  defineTemplate,
  type Contract,
  type ContentProvider,
  type EntityInput,
  type ReadSource,
} from "@docs-sdk-dev/core"
import { projectContent } from "@docs-sdk-dev/core/content"
import { helpContributions, helpReader, signInView } from "../src/help.js"

const openApiDownload = "downloads/sessions.openapi.json"

// Run the default Site against this example with docs build --root examples/content.
export const providers: ContentProvider[] = [
  {
    id: "help",
    revision: "2",
    inputs: [
      "content/sources/sessions.openapi.json",
      "content/sources/auth/en.md",
      "content/sources/auth/zh.md",
      "content/sources/help.json",
    ],
    async collect(read) {
      const spec = await read("content/sources/sessions.openapi.json")
      return {
        entities: await helpContributions(undefined, read),
        assets: [{ path: openApiDownload, bytes: new TextEncoder().encode(spec.text) }],
      }
    },
  },
  {
    id: "support-directory",
    revision: "1",
    inputs: ["content/sources/related-help.json"],
    async collect(read) {
      const source = "content/sources/related-help.json"
      const file = await read(source)
      const entries: { operation: string; article: string; locale: string }[] = JSON.parse(
        file.text,
      )
      return {
        entities: [],
        relations: entries.map((row) => ({
          source: row.operation,
          type: "references",
          target: row.article,
          context: { locale: row.locale },
          provenance: [{ source, revision: file.revision }],
        })),
      }
    },
  },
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

export const collections = (read: ReadSource, entities: readonly EntityInput[]) => {
  const reader = helpReader(entities)
  function fragment(placement: "guide" | "api-reference", locale: string) {
    const view = signInView(reader, placement, locale)
    return {
      markdown: projectContent(view.content).markdown,
      losses: view.content.losses,
      derivedFrom: view.dependencies.map((dep) => dep.entity),
    }
  }
  const template = defineTemplate<{ locale: string }>({
    id: "help",
    source: "content/project.ts",
    sections: [
      {
        id: "instructions",
        build: ({ data }) => fragment("guide", data.locale),
      },
    ],
  })
  const locales = ["en", "zh"]
  const references = locales.map((locale) => {
    const collection = apiReference(
      {
        id: "sessions-" + locale,
        scope: "api",
        spec: "content/sources/sessions.openapi.json",
        entityScope: "sessions",
        context: { locale },
      },
      read,
    )
    return [
      collection.id,
      registerCollection({
        ...collection,
        template: {
          ...collection.template,
          sections: [
            ...collection.template.sections,
            {
              id: "authentication",
              title: locale === "en" ? "Authentication" : "身份验证",
              build: () => fragment("api-reference", locale),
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
        async load() {
          // The independent provider contributes the operation facts once for both page editions.
          return (await collection.load()).map((entry) => ({ ...entry, entities: [] }))
        },
      }),
    ] as const
  })
  return {
    guide: registerCollection(
      defineCollection({
        id: "guide",
        scope: "guide",
        template,
        load: () =>
          locales.map((locale) => ({
            id: "help",
            title: locale === "en" ? "Sign in" : "登录",
            dimensions: { locale },
            data: { locale },
          })),
      }),
    ),
    ...Object.fromEntries(references),
  }
}
