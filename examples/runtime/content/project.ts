import { registerCollection } from "@docs-sdk-dev/cli"
import { exampleRuntimeProvider } from "@docs-sdk-dev/cli/example-runtime"
import {
  defineCollection,
  defineTemplate,
  type EntityInput,
  type ReadSource,
} from "@docs-sdk-dev/core"

export const providers = [
  exampleRuntimeProvider(
    "content/snapshots/react/manifest.json",
    "6f6faabf8e24724e084888e23f3a183e6169f6aa50ccfdbf2ed4d44b2d075433",
  ),
  exampleRuntimeProvider(
    "content/snapshots/solid/manifest.json",
    "d9c88e5a16b02236f29742f5e299be28ae00355a5614d5b9feac2beb5dc610fe",
  ),
]
type Example = {
  title: string
  status: string
  files: Record<string, string>
  checks: { kind: string; status: string }[]
}
export function collections(_read: ReadSource, entities: readonly EntityInput[]) {
  const template = defineTemplate<{ example: Example; entity: string }>({
    id: "example",
    source: "content/project.ts",
    sections: [
      {
        id: "verification",
        title: "Verification",
        build: ({ data }) => ({
          derivedFrom: [data.entity],
          markdown: [
            data.example.status,
            ...data.example.checks.map((check) => "- " + check.kind + ": " + check.status),
          ].join("\n"),
        }),
      },
      {
        id: "source",
        title: "Source files",
        build: ({ data }) => ({
          derivedFrom: [data.entity],
          markdown: Object.entries(data.example.files)
            .map(([path, text]) => {
              const fence = "`".repeat(
                Math.max(3, ...Array.from(text.matchAll(/`+/g), (match) => match[0].length + 1)),
              )
              return "### " + path + "\n\n" + fence + "\n" + text + "\n" + fence
            })
            .join("\n\n"),
        }),
      },
    ],
  })
  return {
    examples: registerCollection(
      defineCollection({
        id: "examples",
        scope: "examples",
        template,
        load: () =>
          entities.map((entity) => {
            const example = entity.data as Example
            return {
              id: entity.id.slice("example:".length).replaceAll("/", "-"),
              title: example.title,
              data: { example, entity: entity.id },
            }
          }),
      }),
    ),
  }
}
