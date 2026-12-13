import { defineCollection, defineTemplate } from "./authoring.js"
import { content } from "./content-registry.js"
import { dimensionDataPath } from "./dimension-data.js"
import { DocsError, type Template, type ReadSource } from "./model.js"
import { canonicalJson, resolveContext, type Context, type EntityInput } from "./semantic.js"
import { defineSource, type SourceAsset } from "./source.js"
import { readTokenFiles, type TokenFact } from "./token-source.js"
import { tokenInput, type TokenAdapter } from "./token-input.js"
import { tokenSample, tokenStyle } from "./token-styles.js"

export interface DesignSystemData {
  tokens: readonly (TokenFact & {
    id: string
    source: string
    sample?: string
    property?: string
    css?: string
    references: readonly string[]
  })[]
  json: string
  css?: string
  preview?: string
}

export const designSystemTemplate = defineTemplate<DesignSystemData>({
  id: "design-system",
  source: "@docs-sdk-dev/core/sources",
  revision: "1",
  sections: [
    { id: "preview", build: ({ data }) => (data.preview ? content.example(data.preview) : null) },
    {
      id: "values",
      title: "Token values",
      build({ data }) {
        const groups = new Map<string, DesignSystemData["tokens"][number][]>()
        for (const token of data.tokens) {
          const group = groups.get(token.type) ?? []
          group.push(token)
          groups.set(token.type, group)
        }
        return {
          ...content.group(
            [...groups].flatMap(([type, tokens]) => {
              const illustrated = tokens.some((token) => token.sample)
              const title = type.replace(/[A-Z]/g, (letter) => " " + letter.toLowerCase())
              return [
                content.heading(title[0]!.toUpperCase() + title.slice(1), 3),
                content.table({
                  columns: [...(illustrated ? ["Sample"] : []), "Token and value"],
                  rows: tokens.map((token) => [
                    ...(illustrated
                      ? [token.sample ? content.image(token.sample, token.path) : ""]
                      : []),
                    [
                      content.inlineCode(token.path),
                      " · ",
                      token.css ?? JSON.stringify(token.resolved),
                      ...token.references.flatMap((ref) => [
                        " ← ",
                        content.inlineCode("{" + ref + "}"),
                      ]),
                      ...(token.description ? [" — " + token.description] : []),
                    ],
                  ]),
                }),
              ]
            }),
          ),
          derivedFrom: data.tokens.map((token) => token.id),
          evidence: "extracted" as const,
        }
      },
    },
    {
      id: "sources",
      title: "Sources",
      build: ({ data }) =>
        content.group([content.list([...new Set(data.tokens.map((token) => token.source))])]),
    },
    {
      id: "exports",
      title: "Downloads",
      build: ({ data }) => ({
        ...content.group([
          content.paragraph([
            content.link(data.json, "Token facts (JSON)"),
            ...(data.css ? [" · ", content.link(data.css, "Supported properties (CSS)")] : []),
          ]),
        ]),
        derivedFrom: data.tokens.map((token) => token.id),
      }),
    },
  ],
})

interface TokenFile extends Pick<Awaited<ReturnType<ReadSource>>, "text" | "revision" | "git"> {
  source: string
  context: Context
}

function reference(scope: string, context: Context, files: TokenFile[], preview?: string) {
  const sources = new Map(files.map((file) => [file.source, file]))
  const dimensions = Object.entries(context).sort(([a], [b]) => (a < b ? -1 : 1))
  const directory = [
    "design-tokens",
    scope,
    ...dimensions.map(([key, value]) => key + "=" + value),
  ].join("/")
  const id = (path: string) => "token:" + scope + "/" + encodeURIComponent(path)
  const assets: SourceAsset[] = []
  function asset(name: string, value: string) {
    const path = directory + "/" + name
    assets.push({ path, bytes: new TextEncoder().encode(value) })
    return "/" + path
  }
  const entities: EntityInput[] = []
  const properties = new Map<string, string>()
  const tokens = readTokenFiles(files).map(({ source, data, references }) => {
    const file = sources.get(source)!
    entities.push({
      id: id(data.path),
      type: "token",
      context,
      data,
      provenance: [{ source, revision: file.revision, symbol: data.path, git: file.git }],
      relations: [...references].map((path) => ({ type: "requires", target: id(path) })),
    })
    const css = tokenStyle(data)
    const sample = css && tokenSample(data, css)
    const property = "--" + data.path.replaceAll(".", "-").replaceAll("$root", "root")
    const supported = css && /^--[a-zA-Z0-9_-]+$/.test(property)
    if (supported) {
      if (properties.has(property))
        throw new DocsError("DOCS_TOKEN_SOURCE", "Duplicate CSS property " + property + ".", {
          source,
        })
      properties.set(property, css)
    }
    return {
      ...data,
      references: [...references],
      id: id(data.path),
      source,
      ...(css && { css }),
      ...(supported && { property }),
      ...(sample && { sample: asset("sample-" + entities.length + ".svg", sample) }),
    }
  })
  const data: DesignSystemData = {
    tokens,
    json: asset("tokens.json", JSON.stringify({ context, tokens }, null, 2) + "\n"),
    ...(properties.size && {
      css: asset(
        "tokens.css",
        ":root {\n" +
          Array.from(properties, ([name, value]) => "  " + name + ": " + value + ";").join("\n") +
          "\n}\n",
      ),
    }),
    ...(preview && { preview }),
  }
  return {
    data,
    entities,
    assets,
    dimensions: { ...context },
    source: files[0]!.source,
    provenance: files.map(({ source, revision, git }) => ({ source, revision, git })),
  }
}

/** Discover captured token sets, preserving edition folders and cross-file references. */
export function designSystemDocs(
  options: {
    scope?: string
    title?: string
    include?: readonly string[]
    exclude?: readonly string[]
    adapter?: TokenAdapter
    template?: Template<DesignSystemData>
    templateConfig?: string
    /** Registered example to render above the static samples. */
    preview?: string
  } = {},
) {
  const {
    scope = "tokens",
    title = "Design tokens",
    include = ["**/*.tokens.json", "**/tokens.json"],
    exclude,
    preview,
  } = options
  const from = defineSource<DesignSystemData>({
    sourceId: scope,
    cache:
      options.adapter || options.include
        ? undefined
        : {
            version: "2",
            inputs: "context",
            options: { scope, title, include, exclude: exclude ?? [], preview: preview ?? null },
          },
    async load({ glob, read, readMetadataModule }) {
      const paths = [...new Set(include.flatMap((pattern) => glob(pattern, { exclude })))].sort()
      if (!paths.length)
        throw new DocsError(
          "DOCS_TOKEN_SOURCE",
          "No token files matched " + include.join(", ") + ".",
          { source: scope },
        )
      const variants = new Map<string, TokenFile[]>()
      const contexts = new Map<string, Context>()
      for (const source of paths) {
        const { context, path } = dimensionDataPath(source, "DOCS_TOKEN_SOURCE")
        const { text, revision, git } = await read(source)
        const group = variants.get(path) ?? []
        group.push({
          source,
          context,
          text: await tokenInput(source, text, options.adapter, readMetadataModule),
          revision,
          git,
        })
        variants.set(path, group)
        contexts.set(canonicalJson(context), context)
      }
      // Shared inputs alone do not define a separate page when a set requires an edition.
      if (
        [...variants.values()].some(
          (group) => !group.some((file) => !Object.keys(file.context).length),
        )
      )
        contexts.delete(canonicalJson({}))
      const records = Array.from(contexts.values(), (context) => {
        const files = Array.from(variants.values()).flatMap((group) => {
          const match = resolveContext(group, context)
          if (match.status === "ambiguous")
            throw new DocsError(
              "DOCS_TOKEN_SOURCE",
              "Ambiguous token files for " + canonicalJson(context) + ".",
              { source: group[0]!.source },
            )
          return match.status === "exact" ? [match.value] : []
        })
        return { id: "reference", title, ...reference(scope, context, files, preview) }
      })
      return { records }
    },
  })
  return defineCollection({
    scope,
    id: scope,
    from,
    template: options.template ?? designSystemTemplate,
    templateConfig: options.templateConfig,
  })
}
