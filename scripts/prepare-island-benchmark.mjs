import { execFileSync } from "node:child_process"
import { copyFile, mkdir, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"

const [checkout, delivery = "ssg"] = process.argv.slice(2)
if (!checkout || !["ssg", "ssr"].includes(delivery))
  throw new Error("Usage: node scripts/prepare-island-benchmark.mjs <checkout> [ssg|ssr]")
const repo = resolve(checkout)
const tag = process.env.ISLAND_BENCH_TAG
if (tag && !/^[a-z0-9-]+$/.test(tag))
  throw new Error("ISLAND_BENCH_TAG must contain lowercase letters, digits or hyphens")
const root = join(repo, ".docs-sdk", "island-benchmark-" + delivery + (tag ? "-" + tag : ""))
const guide = join(root, "content", "pages", "guide")
await mkdir(guide, { recursive: true })
await mkdir(join(root, "site"), { recursive: true })

const counters = [
  {
    name: "SolidCounter",
    framework: "solid",
    file: "counter.ts",
    mounted: "Solid count 0",
    preload: "eager",
  },
  { name: "ReactCounter", framework: "react", file: "react-counter.ts", mounted: "React count 0" },
  {
    name: "VueCounter",
    framework: "vue",
    file: "vue-counter.vue",
    mounted: "Vue count 0",
    preload: "near-viewport",
  },
  {
    name: "SvelteCounter",
    framework: "svelte",
    file: "svelte-counter.svelte",
    mounted: "Svelte count 0",
  },
]
await Promise.all(
  counters
    .filter(({ framework }) => framework !== "react")
    .map(({ file }) =>
      copyFile(join(repo, "examples", "next", "site", file), join(root, "site", file)),
    ),
)
await writeFile(
  join(root, "site", "react-counter.ts"),
  `import { createElement, useState } from "react"
export default function ReactCounter() {
  const [count, setCount] = useState(0)
  return createElement("button", { onClick: () => setCount(count + 1) }, "React count " + count)
}
`,
)
const component = (source) =>
  JSON.stringify({
    name: source.name,
    framework: source.framework,
    web: "site/" + source.file,
    activation: "interaction",
    preload: source.preload,
  })
await writeFile(
  join(root, "docs.config.ts"),
  `import { defineComponent, defineConfig } from "@docs-sdk-dev/site/config"
export default defineConfig({
  components: [${counters.map((source) => `defineComponent({ ...${component(source)} as const, markdown: () => "Counter preview." })`).join(", ")}],
})
`,
)
const sections = (repeat) =>
  Array.from({ length: repeat }, (_, index) =>
    counters.map(({ name }) => `## ${name} ${index + 1}\n\n<${name} />\n`).join("\n"),
  ).join("\n")
await writeFile(
  join(guide, "previews.mdx"),
  "---\norder: 2\n---\n# Previews\n\n" + sections(1) + "\n[Static guide](/guide/static/)\n",
)
await writeFile(join(guide, "many.mdx"), "---\norder: 3\n---\n# Many previews\n\n" + sections(12))
await writeFile(
  join(guide, "static.md"),
  "---\norder: 1\n---\n# Static guide\n\nRead without interactive examples.\n\n[Previews](/guide/previews/)\n",
)
execFileSync(
  process.execPath,
  [
    join(repo, "packages", "cli", "dist", "cli.js"),
    "build",
    "--root",
    root,
    ...(delivery === "ssr" ? ["--ssr"] : []),
  ],
  { cwd: repo, stdio: ["ignore", "inherit", "inherit"] },
)

const actions = counters.map(({ name, mounted }) => ({ trigger: "Open " + name, mounted }))
const target = {
  label: "solid-" + delivery,
  ...(delivery === "ssg" && { directory: join(root, "dist", "site") }),
  scenarios: [
    {
      name: "static",
      path: "/guide/static/",
      heading: "Static guide",
      next: { selector: 'main a[href="/guide/previews/"]', heading: "Previews" },
    },
    { name: "read-only", path: "/guide/previews/", heading: "Previews" },
    { name: "activate", path: "/guide/previews/", heading: "Previews", actions },
    { name: "many", path: "/guide/many/", heading: "Many previews", actions },
  ],
}
await writeFile(join(root, "benchmark-target.json"), JSON.stringify(target, null, 2) + "\n")
