import { readCollection } from "./fixtures/read-collection.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { exampleProps } from "@docs-sdk-dev/typescript"
import { componentReference } from "@docs-sdk-dev/solid/component-reference"
import { readFile } from "node:fs/promises"

test("exampleProps reads the literal props of an example that is one element of the component", () => {
  const read = (code: string) => exampleProps(code, "example.tsx", "Badge")
  assert.deepEqual(
    read(
      `export default function Example() {\n  return <Badge tone="info" count={3} pill outline={false}>New</Badge>\n}`,
    ),
    { tone: "info", count: 3, pill: true, outline: false, children: "New" },
  )
  assert.deepEqual(read("export default () => (<Badge label={'x'} />)"), { label: "x" })
  for (const code of [
    "export default () => <div><Badge /></div>",
    "export default () => <Other />",
    "export default () => <Badge {...props} />",
    "export default () => <Badge count={n} />",
    "export default () => <Badge>{name}</Badge>",
    "export default function Example() { const a = 1; return <Badge /> }",
    "export const Example = () => <Badge />",
  ])
    assert.equal(read(code), undefined, code)
})

test("the component reference gives a playground for props a control can edit, starting from the example", async () => {
  const files: Record<string, string> = {
    "src/badge.tsx": `export interface BadgeProps {
  /** Text shown. */
  label: string
  /** Visual tone. */
  tone?: "info" | "warning"
  /** How many. @default 1 */
  count?: number
  /** Rounded ends. */
  pill?: boolean
  /** Called on click. */
  onPress?: () => void
}
export function Badge(props: BadgeProps) { return null }`,
    "src/badge-example.tsx": `import { Badge } from "./badge"\nexport default function Example() {\n  return <Badge label="Beta" tone="info" />\n}`,
    "src/wrapped-example.tsx": `import { Badge } from "./badge"\nexport default () => <div><Badge label="Beta" /></div>`,
  }
  const read = async (path: string) => ({
    text: files[path] ?? (await readFile("apps/playground/" + path, "utf8")),
    revision: "r",
  })
  const collection = (example: string) =>
    componentReference({
      id: "ui",
      scope: "ui",
      entries: [
        {
          id: "badge",
          title: "Badge",
          data: {
            source: "src/badge.tsx",
            export: "Badge",
            example,
            summary: "A badge.",
            accessibility: "Text.",
          },
        },
      ],
    })
  const [entry] = (await readCollection(collection("src/badge-example.tsx"), read)) as unknown as {
    data: { controls?: unknown }
  }[]
  assert.deepEqual(
    entry!.data.controls,
    {
      source: "src/badge.tsx",
      export: "Badge",
      props: [
        { name: "label", description: "Text shown.", kind: "string", value: "Beta" },
        {
          name: "tone",
          description: "Visual tone.",
          kind: "select",
          options: ["info", "warning"],
          value: "info",
        },
        { name: "count", description: "How many.", kind: "number", value: 1 },
        { name: "pill", description: "Rounded ends.", kind: "boolean", value: false },
      ],
    },
    "onPress has no control; count starts from its @default",
  )
  const [wrapped] = (await readCollection(
    collection("src/wrapped-example.tsx"),
    read,
  )) as unknown as {
    data: { controls?: unknown }
  }[]
  assert.equal(wrapped!.data.controls, undefined, "a wrapped example stays a plain example")
})
