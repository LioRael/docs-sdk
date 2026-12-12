import { expect, test } from "@playwright/test"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { serveDev } from "../packages/cli/src/dev.ts"
import { openDocs } from "@docs-sdk-dev/reader"
import { digest } from "../packages/node/src/project.ts"

test("a discovered directory runs the selected native preview and lists its own captured files", async ({
  page,
}) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/discovered-examples-"))
  let server: Awaited<ReturnType<typeof serveDev>> | undefined
  try {
    async function file(path: string, text: string) {
      await mkdir(dirname(join(root, path)), { recursive: true })
      await writeFile(join(root, path), text)
    }
    await file(
      "docs.config.ts",
      `
import {examples,discover} from "@docs-sdk-dev/core/sources"
import {defineCollection} from "@docs-sdk-dev/core/authoring"
const defaults = examples({root:"./demos"})
const custom = examples({root:"./variants",discover:[
  discover.files({pattern:"{framework}/{id:**}.tsx",exclude:["json/**"],map:({captures,file})=>({id:captures.id,module:file,when:{framework:captures.framework},files:["react/label.ts"]})}),
  discover.modules({pattern:"**/example.meta.ts"}),
  discover.modules({pattern:"**/example.meta.json"}),
  async host => [{id:"provided",module:"react/basic.tsx",when:{framework:"react"},markdown:(await host.read("description.txt")).text}],
]})
export default {dimensions:{framework:{kind:"preference",values:["react","vue","solid"],default:"react"}},
  sources:[defaults], collections:[defineCollection({id:"showcase",from:custom})]}
`,
    )
    await file("variants/description.txt", "Custom discovery text")
    await file("variants/react/label.ts", 'export const label = "React table"')
    await file(
      "variants/react/basic.tsx",
      'import React, {useState} from "react"; import {label} from "./label"; export default function Demo(){const [v,set]=useState(0);return React.createElement("button",{onClick:()=>set(v+1)},label+" "+v)}',
    )
    await file(
      "variants/vue/example.meta.ts",
      'import {fallback} from "./description";export default {id:"basic",module:"./basic.vue",when:{framework:"vue"},files:["./label.ts"],markdown:fallback}',
    )
    await file("variants/vue/description.ts", 'export const fallback = "Portable Vue table"')
    await file("variants/vue/label.ts", 'export const label = "Vue table"')
    await file(
      "variants/vue/basic.vue",
      '<script setup>import {ref} from "vue";import {label} from "./label";const v=ref(0)</script><template><button @click="v++">{{ label }} {{ v }}</button></template>',
    )
    await file(
      "variants/json/example.meta.json",
      JSON.stringify({
        id: "from-json",
        module: "demo.tsx",
        when: { framework: "react" },
        markdown: "JSON table",
      }),
    )
    await file(
      "variants/json/demo.tsx",
      'import React from "react";export default ()=>React.createElement("output",null,"JSON preview")',
    )
    await file(
      "demos/welcome.react.tsx",
      'import React from "react";export default ()=>React.createElement("output",null,"Conventional preview")',
    )
    await file("content/pages/guide/table.mdx", '# Native table\n\n<Example ref="basic" />')
    await file(
      "content/pages/guide/nearby.react.tsx",
      'import React from "react"; export default () => React.createElement("output", null, "Colocated preview")',
    )
    await file(
      "content/pages/guide/other.mdx",
      '# Other tables\n\n<Example ref="from-json" />\n\n<Example ref="provided" />\n\n<Example ref="welcome" />\n\n<Example ref="./nearby" />',
    )
    server = await serveDev(root, { port: 0, log() {} })
    const address = (path: string) => new URL(path, server!.url).href
    for (const [framework, label, entry] of [
      ["react", "React table", "basic.tsx"],
      ["vue", "Vue table", "basic.vue"],
    ] as const) {
      await page.goto(address("/guide/table/?ctx.framework=" + framework))
      await page.getByRole("button", { name: label + " 0" }).click()
      await expect(page.getByRole("button", { name: label + " 1" })).toBeVisible()
      await page.getByRole("tab", { name: "Code", exact: true }).click()
      const source = page.getByRole("tabpanel", { name: "Code", exact: true })
      const file = page.getByRole("combobox", { name: "Example source" })
      await expect(file).toHaveText(entry)
      await file.press("Enter")
      const options = page.getByRole("listbox").getByRole("option")
      await expect(options).toHaveText([entry, "label.ts"])
      await page.getByRole("option", { name: "label.ts", exact: true }).click()
      await expect(file).toHaveText("label.ts")
      await expect(source.locator("pre[data-docs-example-source] code")).toContainText(
        'export const label = "' + label + '"',
      )
    }
    await page.goto(address("/guide/other/"))
    await expect(page.getByText("Colocated preview", { exact: true })).toBeVisible()
    expect((await page.request.get(address("/guide/nearby.react/"))).status()).toBe(404)
    await expect(page.getByText("Conventional preview", { exact: true })).toBeVisible()
    await expect(page.getByText("JSON preview", { exact: true })).toBeVisible()
    await expect(page.getByText("Custom discovery text", { exact: true })).toHaveCount(0)
    const out = join(root, "dist/site")
    const inventory = await readFile(join(out, "artifacts.json"))
    const reader = await openDocs({
      revision: digest(inventory),
      host: { sha256: digest, readBytes: (path) => readFile(join(out, path)) },
    })
    const portable = await reader.read("guide/other")
    expect(portable.status).toBe("exact")
    if (portable.status === "exact")
      expect(portable.value.markdown).toContain("Custom discovery text")
    const vue: typeof reader = reader.withContext({ framework: "vue" })
    const rows = await vue.collection<{ files: string[] }>(
      "showcase",
      (value) => value as { files: string[] },
      { type: "example" },
    )
    expect(rows.some((row) => row.value.files.includes("variants/vue/label.ts"))).toBe(true)
  } finally {
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("a project without config activates an example beside its page", async ({ page }) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/plain-examples-"))
  let server: Awaited<ReturnType<typeof serveDev>> | undefined
  try {
    const content = join(root, "content")
    await mkdir(content)
    await writeFile(
      join(content, "_meta.json"),
      JSON.stringify({
        defaults: {
          dimensionDefinitions: {
            framework: { kind: "preference", values: ["solid", "react"], default: "solid" },
          },
        },
      }),
    )
    await writeFile(join(content, "index.mdx"), '# Example\n\n<Example ref="./counter" />\n')
    await writeFile(
      join(content, "markdown.md"),
      "# Markdown example\n\n:::example ./counter\n:::\n",
    )
    await writeFile(
      join(content, "counter.solid.tsx"),
      'import {createSignal} from "solid-js"; export default function Counter() { const [count, setCount] = createSignal(0); return <button onClick={() => setCount(count() + 1)}>Count {count()}</button> }',
    )
    server = await serveDev(root, { port: 0, log() {} })
    for (const path of ["/", "/markdown/"]) {
      await page.goto(new URL(path, server.url).href)
      await page.getByRole("button", { name: "Count 0" }).click()
      await expect(page.getByRole("button", { name: "Count 1" })).toBeVisible()
    }
    expect((await page.request.get(new URL("/counter.solid/", server.url).href)).status()).toBe(404)
  } finally {
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})
