import { hostContexts } from "../apps/web/content/contexts/framework.context.ts"
import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, join, posix, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { documentMarkdown, type Document } from "@docs-sdk-dev/core"
import { capture } from "../packages/node/src/project.ts"
import { prepareProjectAnalysis } from "../packages/node/src/project-analysis.ts"

const packageGuidesByRole = {
  core: [
    "sdk/content-model",
    "sdk/identity",
    "sdk/context",
    "sdk/persistence",
    "sdk/contracts",
    "sdk/resource-generation",
  ],
  reader: ["sdk/reader", "sdk/composition", "sdk/reader-storage"],
  linker: ["sdk/linker"],
  node: [
    "sdk/sources",
    "sdk/extensions",
    "sdk/publication",
    "sdk/reader-storage",
    "sdk/sdk-validation",
  ],
  web: ["framework/application", "framework/events", "framework/surfaces", "framework/rendering"],
  site: ["site/authoring", "site/editions", "site/search", "site/navigation", "site/appearance"],
  solid: ["framework/hosts", "framework/rendering", "framework/vite"],
  react: ["framework/hosts", "framework/rendering"],
  next: ["framework/hosts", "framework/hosts/next-native-preview"],
  astro: ["framework/hosts/astro"],
} as const

function installedMarkdown(
  document: Document,
  path: string,
  paths: ReadonlyMap<string, string>,
  subset: ReadonlySet<string>,
) {
  const markdown = documentMarkdown(document).replace(
    /\]\((\/[^\s)#]*)(#[^\s)]*)?\)/g,
    (_, route, fragment = "") => {
      const target = paths.get(route.split("?")[0]!)
      if (target && subset.has(target))
        return "](" + posix.relative(posix.dirname(path), target) + fragment + ")"
      return "](https://docs-sdk.dev" + route + fragment + ")"
    },
  )
  if (path === "site/navigation.md" || path === "zh-CN/site/navigation.md") {
    return markdown.replace(
      /^### (?:Edit the layout in place|就地编辑页面布局)\n[\s\S]*?(?=^### )/m,
      path.startsWith("zh-CN/")
        ? "在 Solid Site 编辑模式中，点区域里的 **Add item**，或用页头加号的 **Placement** 选择区域。\n\n"
        : "In Solid Site Edit Mode, use **Add item** in the region or **Placement** from the header’s add control.\n\n",
    )
  }
  if (path !== "site/appearance.md" && path !== "zh-CN/site/appearance.md") return markdown

  // Keep Site setup offline and point to the full server and app integration examples.
  const page = "https://docs-sdk.dev" + document.route
  const plugins = page + "#use-the-plugins-in-react-and-next"
  return markdown
    .replace(
      /^(?:React and Next hosts read the types|React 和 Next 宿主从发布产物读取类型)[\s\S]*?(?=^## )/m,
      "[React · Next.js · TwoSlash](" + page + "#show-types-in-code-blocks)\n\n",
    )
    .replace(
      /^(## (?:Answer questions with AI|使用 AI 回答问题)\n[\s\S]*?^```\n)\n[\s\S]*?(?=^## )/m,
      "$1\n[createAskHandler · ask.ts](" + page + "#answer-questions-with-ai)\n\n",
    )
    .replace(
      /^(## (?:Use the plugins in React and Next|在 React 和 Next 中使用插件)\n)\n[\s\S]*?(?=^## )/m,
      "$1\n[lib/docs-page.tsx · app/layout.tsx](" + plugins + ")\n\n",
    )
}

/** Compile the same sources used by the website. Keep only text in each installed manual. */
export async function packagedManuals(root: string) {
  const web = resolve(root, "apps/web")
  const snapshot = await capture(web)
  const { model } = await prepareProjectAnalysis(web, snapshot)
  const documents = await model.compile()
  const paths = new Map(documents.map((doc) => [doc.route, doc.route.slice(1, -1) + ".md"]))
  const manuals = new Map<string, Map<string, string>>()
  for (const [owner, guides] of Object.entries(packageGuidesByRole)) {
    const pkg = JSON.parse(
      await readFile(resolve(root, "packages", owner, "package.json"), "utf8"),
    ) as {
      name: string
      version: string
    }
    const selected = new Set<string>(
      guides.flatMap((guide) => [guide + ".md", "zh-CN/" + guide + ".md"]),
    )
    const manual = new Map<string, string>()
    const guideIndex = [
      `# Docs SDK guides (${pkg.name} ${pkg.version})`,
      "",
      "Read the guide for your task and verify API signatures in the installed package declarations.",
      "",
    ]
    for (const doc of documents) {
      const path = paths.get(doc.route)!
      if (!selected.has(path)) continue
      const host =
        owner === "solid" || owner === "react" || owner === "next" ? hostContexts[owner] : undefined
      const variant =
        host &&
        doc.contextVariants?.find(({ context }) =>
          Object.entries(host).every(([key, value]) => context[key] === value),
        )
      const edition = variant ? variant.document : doc
      manual.set(path, installedMarkdown(edition, path, paths, selected))
      guideIndex.push(`- [${edition.title}](./${path})`)
    }
    for (const guide of guides) {
      if (!manual.has(guide + ".md")) throw Error(`Missing installed guide for ${owner}: ${guide}`)
    }
    manual.set("index.md", guideIndex.join("\n") + "\n")
    manuals.set(owner, manual)
  }
  return manuals
}

async function writeText(root: string, path: string, body: string) {
  const target = join(root, path)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, body)
}

export async function packageGuides(root: string) {
  const manuals = await packagedManuals(root)
  for (const [owner, manual] of manuals) {
    const target = resolve(root, "packages", owner, "docs")
    await rm(target, { recursive: true, force: true })
    for (const [path, text] of manual) await writeText(target, path, text)
  }
  return { packages: manuals.size }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(await packageGuides(fileURLToPath(new URL("../", import.meta.url))))
}
