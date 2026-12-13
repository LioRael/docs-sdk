import type { ExampleModule } from "@docs-sdk-dev/core"
import { readCollection } from "./fixtures/read-collection.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { exampleProps } from "@docs-sdk-dev/typescript"
import type { SourceRecord } from "@docs-sdk-dev/core/sources"
import type { ComponentPage } from "@docs-sdk-dev/typescript/component-docs"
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
        { name: "pill", description: "Rounded ends.", kind: "boolean" },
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

test("component docs follow workspace exports, declared examples and catalog metadata in the requested scope", async () => {
  const { componentDocs } = await import("@docs-sdk-dev/typescript/component-docs")
  const files: Record<string, string> = {
    "package.json": JSON.stringify({ workspaces: ["packages/*"] }),
    "packages/ui/package.json": JSON.stringify({
      name: "@example/ui",
      version: "2.1.0",
      exports: "./src/index.ts",
      peerDependencies: { react: "*" },
    }),
    "packages/ui/src/index.ts": 'export { Badge } from "./badge"',
    "packages/ui/src/badge.tsx":
      "/** A status label. */\nexport function Badge(props:{label:string; muted?:boolean}){return <b>{props.label}</b>}",
    "packages/ui/src/badge.example.tsx":
      'import { Badge } from "./badge"\nexport default ()=><Badge label="Beta" />',
    "packages/other/package.json": JSON.stringify({ private: true }),
    "packages/other/src/index.tsx": "export function Link(){return <a/>}",
    "registry.json": JSON.stringify({
      items: [
        {
          name: "status",
          dependencies: ["clsx"],
          registryDependencies: ["button"],
          files: [{ path: "packages/ui/src/badge.tsx" }],
        },
      ],
    }),
    "stories.json": JSON.stringify({
      v: 5,
      entries: {
        "badge--default": {
          id: "badge--default",
          title: "Badge",
          type: "story",
          name: "Default",
          componentPath: "./packages/ui/src/badge.tsx",
          importPath: "./badge.stories.tsx",
        },
      },
    }),
  }
  const {
    collections: [collection],
  } = componentDocs({
    scope: "ui",
    select: ["Badge"],
    registry: "registry.json",
    storybook: { index: "stories.json", url: "https://example.org/stories/" },
  })
  const read = async (path: string) => ({ text: files[path]!, revision: "test" })
  const entries = await readCollection(collection, read, Object.keys(files))
  assert.equal(entries.length, 1)
  const entry = entries[0]!
  assert.equal(entry.description, "A status label.")
  assert.equal(entry.data?.ids.component, "component:ui/badge")
  assert.equal(entry.data?.specifier, "@example/ui")
  assert.equal(entry.data?.version, "2.1.0")
  assert.equal(entry.data?.registry, "status")
  assert.match(entry.data!.stories![0]!.href, /badge--default/)
  const example = entry.data?.preview?.example as ExampleModule | undefined
  assert.equal(example?.framework, "react")
  assert.equal(example?.controls?.props[0]?.value, "Beta")
  assert.equal(example?.controls?.props[1]?.value, undefined)
  assert.equal(example?.preview?.importFrom, "@example/ui")
  const {
    collections: [linked],
  } = componentDocs({
    scope: "ui",
    registry: { index: "registry.json", url: "https://example.org/r/" },
    storybook: {
      index: "stories.json",
      url: "https://example.org/stories/",
      examples: { "badge--default": "badge-demo" },
    },
  })
  const badge = (await readCollection(linked, read, Object.keys(files))).find(
    (item) => item.id === "badge",
  )!
  assert.equal(badge.data?.preview?.exampleRef, "badge-demo")
  assert.deepEqual(badge.data?.registryItem, {
    name: "status",
    files: ["packages/ui/src/badge.tsx"],
    dependencies: ["clsx"],
    registryDependencies: ["button"],
    install: "npx shadcn add https://example.org/r/status.json",
  })
  delete files["packages/ui/src/badge.example.tsx"]
  assert.equal(
    (await readCollection(collection, read, Object.keys(files)))[0]!.data?.preview,
    undefined,
  )
})

test("workspace implementations share identity while keeping their own props, previews and sources", async () => {
  const { componentDocs } = await import("@docs-sdk-dev/typescript/component-docs")
  const files: Record<string, string> = {}
  for (const framework of ["solid", "react"]) {
    const dir = "packages/" + framework + "/"
    files[dir + "package.json"] = JSON.stringify({
      name: "@kit/" + framework,
      exports: "./index.ts",
      peerDependencies: { [framework === "solid" ? "solid-js" : "react"]: "*" },
    })
    files[dir + "index.ts"] = 'export { Badge } from "./badge"'
    files[dir + "badge.tsx"] =
      'type Tone="info"|"warning";export function Badge(props:{label:string; ' +
      (framework === "react" ? "onPress?:()=>void" : "pill?:boolean") +
      ";tone?:Tone}){return <b>{props.label}</b>}"
    files[dir + "badge.example.tsx"] =
      'import { Badge } from "./badge"\nexport default ()=><Badge label="' + framework + '" />'
  }
  const read = async (path: string) => ({ text: files[path]!, revision: files[path]! })
  const {
    collections: [collection],
  } = componentDocs({
    framework: { dimension: "renderer" },
    editions: [{ dimensions: { locale: "en" } }, { dimensions: { locale: "fr" } }],
  })
  const load = () => readCollection(collection, read, Object.keys(files))
  const records = await load()
  assert.equal(records.length, 4)
  for (const record of records) {
    const framework = record.dimensions?.renderer
    assert.ok(framework === "solid" || framework === "react")
    assert.equal(record.data?.ids.component, "component:components/badge")
    assert.equal(record.data?.packageName, "@kit/" + framework)
    assert.equal(record.data?.framework, framework)
    assert.deepEqual(record.when, { renderer: framework })
    assert.equal(record.data?.component.props[1]?.name, framework === "react" ? "onPress" : "pill")
    assert.ok(record.entities?.length)
    for (const entity of record.entities!) assert.deepEqual(entity.context, record.dimensions)
    const example = record.data?.preview?.example as ExampleModule
    assert.equal(example.framework ?? "solid", framework)
    assert.equal(example.controls?.props[0]?.value, framework)
    assert.deepEqual(example.controls?.props.find((control) => control.name === "tone")?.options, [
      "info",
      "warning",
    ])
    assert.equal(example.source, "packages/" + framework + "/badge.example.tsx")
  }
  files["packages/solid/package.json"] = files["packages/solid/package.json"]!.replace(
    "@kit/",
    "@other/",
  )
  await assert.rejects(load(), /Cannot pair badge/)
  files["packages/react/index.ts"] = 'export { Badge as Status } from "./badge"'
  const {
    collections: [paired],
  } = componentDocs({
    framework: {
      dimension: "renderer",
      react: {
        packageJson: "packages/react/package.json",
        map: ({ name }) => (name === "Status" ? { id: "badge", title: "Badge" } : {}),
        overrides: { Status: { sections: { usage: { omit: true } } } },
      },
      solid: { packageJson: "packages/solid/package.json" },
    },
    overrides: { Status: { sections: { source: { title: "Declaration" } } } },
  })
  const variants = await readCollection(paired, read, Object.keys(files))
  assert.deepEqual(
    variants.map((record) => record.id),
    ["badge", "badge"],
  )
  assert.deepEqual(variants.find((record) => record.dimensions?.renderer === "react")?.sections, {
    usage: { omit: true },
    source: { title: "Declaration" },
  })
  files["packages/react/index.ts"] = "export {}"
  const remaining = await readCollection(paired, read, Object.keys(files))
  assert.deepEqual(
    remaining.map((record) => record.dimensions),
    [{ renderer: "solid" }],
  )
})

test("typed framework contracts keep native slots, events, variant types and executable example files", async () => {
  const { componentDocs } = await import("@docs-sdk-dev/typescript/component-docs")
  const files: Record<string, string> = {
    "packages/vue/index.d.ts": `import type { FunctionalComponent as View } from 'vue'
      interface Props { size: "small" | "large"; only?: string }
      interface Events { action: [value: number] }
      interface Slots { leading?: (row: Props) => string }
      export declare const Badge: View<Props, Events, Slots>`,
    "packages/svelte/index.d.ts": `import type { Snippet } from "svelte"
      interface Props { label: string; leading?: Snippet; onAction?: (value: number) => void }
      export declare const Badge: import("svelte").Component<Props>`,
    "packages/vue/Badge.example.vue": `<script setup>import {Badge} from "@kit/vue"</script><template><Badge size="small"/></template>`,
    "packages/svelte/Badge.example.svelte": `<script>import {Badge} from "@kit/svelte"</script><Badge label="Beta"/>`,
    "packages/react/index.d.ts": `import type * as React from "react"
      export declare const Badge: React.FC<{children?: string;onChange?:string}>`,
    "packages/solid/index.tsx": `export function Badge(props:{
      /** @slot */
      leading?:string; label:string
    }) {return <b>{props.label}</b>}`,
  }
  for (const runtime of ["vue", "svelte", "solid", "react"]) {
    files["packages/" + runtime + "/package.json"] = JSON.stringify({
      name: "@kit/" + runtime,
      peerDependencies: { [runtime === "solid" ? "solid-js" : runtime]: "*" },
      exports:
        runtime === "solid" ? "./index.tsx" : { types: "./index.d.ts", default: "./index.js" },
    })
  }
  const read = async (path: string) => ({ text: files[path]!, revision: "r" })
  const {
    collections: [collection],
  } = componentDocs({ framework: { dimension: "renderer" } })
  const records: readonly SourceRecord<ComponentPage>[] = await readCollection(
    collection,
    read,
    Object.keys(files),
  )
  assert.equal(records.length, 4)
  const byRuntime = (name: string) => records.find((r) => r.dimensions?.renderer === name)!
  for (const runtime of ["vue", "svelte"]) {
    const data = byRuntime(runtime).data!
    assert.equal(data.ids.component, "component:components/badge")
    const sample = data.preview?.example as ExampleModule
    assert.equal(sample.framework, runtime)
    assert.equal(sample.source, "packages/" + runtime + "/Badge.example." + runtime)
    assert.equal(sample.controls, undefined)
  }
  const vue = byRuntime("vue")
  assert.equal(vue.data?.component.props[0]?.role, "variant")
  assert.deepEqual(vue.data?.component.props[0]?.variants, ["small", "large"])
  assert.equal(vue.data?.component.events?.[0]?.type, "[value: number]")
  assert.equal(vue.data?.component.slots?.[0]?.name, "leading")
  assert.equal(
    vue.entities?.find((e) => e.id === "symbol:components/badge#slot.leading")?.provenance?.[0]
      ?.source,
    "packages/vue/index.d.ts",
  )
  assert.deepEqual(
    byRuntime("svelte").data?.component.props.map((p) => p.role),
    [undefined, "slot", "event"],
  )
  assert.deepEqual(
    byRuntime("react").data?.component.props.map((p) => p.role),
    ["slot", undefined],
  )
  assert.equal(byRuntime("solid").data?.component.props[0]?.role, "slot")
  const {
    collections: [mismatch],
  } = componentDocs({
    framework: { dimension: "renderer", svelte: { packageJson: "packages/vue/package.json" } },
  })
  await assert.rejects(
    readCollection(mismatch, read, Object.keys(files)),
    /vue component contract in a svelte entry/,
  )
})
