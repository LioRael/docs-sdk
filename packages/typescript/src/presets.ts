import { defineSource } from "@docs-sdk-dev/core/sources"
import { defineCollection, defineTemplate } from "@docs-sdk-dev/core/authoring"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
import {
  capturedProgram,
  components,
  componentTemplate,
  type ComponentOptions,
} from "./components.js"
import { extractSdkExports, type SdkExport } from "./sdk-exports.js"
import {
  moduleReference,
  type SdkModuleReferenceOptions,
  type SdkPackageReferenceOptions,
} from "./module-reference.js"

export function componentLibrary({
  scope = "components",
  ...options
}: ComponentOptions & { scope?: string }) {
  return defineExtension({
    id: "presets/component-library/" + scope,
    version: "1",
    collections: [
      defineCollection({
        id: scope,
        scope,
        from: components(options),
        template: componentTemplate(),
      }),
    ],
  })
}

export interface SdkEntryReferenceOptions {
  entry: string
  scope?: string
  exports?: readonly string[]
  tsconfig?: string
  id?: (name: string) => string
}

/** Generate public declarations from a project entry or from installed package exports. */
export function sdkReference(
  options: SdkEntryReferenceOptions | SdkModuleReferenceOptions | SdkPackageReferenceOptions,
) {
  if ("packages" in options || "modules" in options) return moduleReference(options)
  const scope = options.scope ?? "sdk"
  const template = defineTemplate<{ symbol: string; value: SdkExport }>({
    id: "sdk-export",
    revision: "sdk-reference-v1",
    source: "@docs-sdk-dev/typescript",
    sections: [
      {
        id: "declaration",
        build: ({ data, source }) => ({
          source,
          derivedFrom: [data.symbol],
          markdown: [data.value.description, "```typescript\n" + data.value.declaration + "\n```"]
            .filter(Boolean)
            .join("\n\n"),
        }),
      },
    ],
  })
  return defineExtension({
    id: "presets/sdk-reference/" + scope,
    version: "1",
    collections: [
      defineCollection({
        id: scope,
        scope,
        template,
        from: defineSource({
          async load(context) {
            const { program, sources, paths } = await capturedProgram(options, context, true)
            return {
              records: await paths.flatMap((source) =>
                extractSdkExports(program, { source, scope, exports: options.exports }, (file) => {
                  const input = sources.get(file.fileName)!
                  return {
                    source: file.fileName.slice(1),
                    revision: input.revision,
                    git: input.git,
                  }
                }).map((entity) => ({
                  id:
                    options.id?.(entity.data.name) ??
                    entity.data.name
                      .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
                      .replace(/[^a-zA-Z0-9]+/g, "-")
                      .replace(/^-|-$/g, "")
                      .toLowerCase(),
                  title: entity.data.name,
                  source: source.slice(1),
                  data: { symbol: entity.id, value: entity.data },
                  entities: [entity],
                })),
              ),
            }
          },
        }),
      }),
    ],
  })
}
