import { createHash } from "node:crypto"
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { llmsText } from "@docs-sdk-dev/core"
import { prepareDeployment } from "@docs-sdk-dev/node/internal/deployment"
import type { Manifest } from "@docs-sdk-dev/reader"

const root = "apps/web"
const deployment = await prepareDeployment(root, { target: "vercel", hybrid: true })
const output = ".vercel/output"
await rm(output, { recursive: true, force: true })
await cp(join(deployment.directory, ".vercel/output"), output, { recursive: true })
const files = join(output, "static")
const manifest = JSON.parse(await readFile(join(files, "manifest.json"), "utf8")) as Manifest
const home = manifest.documents.find((page) => page.route === "/get-started/introduction/")
if (!home) throw new Error("The Docs SDK introduction must be included in the publication.")

const indexes = [
  {
    path: "/developers/llms.txt",
    title: "Docs SDK developer documentation",
    includes: (page: Manifest["documents"][number]) =>
      page.identity.scope === "agent" ||
      (page.identity.scope === "project" && page.identity.id === "developers"),
  },
  {
    path: "/reference/llms.txt",
    title: "Docs SDK reference",
    includes: (page: Manifest["documents"][number]) => page.identity.scope === "reference",
  },
]
for (const index of indexes) {
  const path = join(files, index.path.slice(1))
  const documents = manifest.documents.filter(index.includes)
  if (!documents.length) throw new Error("No published pages for " + index.path)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, llmsText({ documents }, index.title))
}

const implementation = join(output, "functions/__docs_sdk_public.func")
const markdownFunction = join(output, "functions/__docs_sdk_markdown.func")
const publicFiles = join(implementation, "public")
await mkdir(publicFiles, { recursive: true })
await cp(join(root, "deployment/public-docs.mjs"), join(implementation, "public-docs.mjs"))
await writeFile(
  join(implementation, "index.mjs"),
  `import { prefersMarkdown } from "./markdown-delivery.mjs"
import { handlePublicDocs } from "./public-docs.mjs"
export default (request, response) =>
  handlePublicDocs(request, response, prefersMarkdown(request.headers.accept))
`,
)
await cp(join(markdownFunction, ".vc-config.json"), join(implementation, ".vc-config.json"))
await cp(
  join(markdownFunction, "markdown-delivery.mjs"),
  join(implementation, "markdown-delivery.mjs"),
)
await cp(join(files, "404.html"), join(publicFiles, "404.html"))

const documents = manifest.documents.map((page) => ({
  route: page.route,
  title: page.title,
  description: page.description,
  dimensions: page.identity.dimensions,
  markdownPath: page.markdown,
}))
await writeFile(
  join(publicFiles, "catalog.json"),
  JSON.stringify({ buildRevision: manifest.buildRevision, documents }),
)
for (const path of new Set(documents.map((page) => page.markdownPath))) {
  const destination = join(publicFiles, path)
  await mkdir(dirname(destination), { recursive: true })
  await cp(join(files, path), destination)
}

const skillPaths = ["docs-site", "docs-framework", "docs-sdk"]
const skillOutput = join(files, ".well-known/agent-skills")
await mkdir(skillOutput, { recursive: true })
const skills = await Promise.all(
  skillPaths.map(async (name) => {
    const source = join("skills", name)
    const entry = await readFile(join(source, "SKILL.md"))
    const frontMatter = entry.toString().split("---", 3)[1]
    const description = frontMatter?.match(/^description: (.+)$/m)?.[1]
    if (!description) throw new Error("Missing agent skill description: " + name)
    await cp(source, join(skillOutput, name), { recursive: true })
    return {
      name,
      type: "skill-md",
      description,
      url: "https://docs-sdk.dev/.well-known/agent-skills/" + name + "/SKILL.md",
      digest: "sha256:" + createHash("sha256").update(entry).digest("hex"),
    }
  }),
)
await writeFile(
  join(skillOutput, "index.json"),
  JSON.stringify({
    $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
    skills,
  }) + "\n",
)

const configPath = join(output, "config.json")
interface Route {
  src?: string
  dest?: string
  methods?: string[]
  has?: { type: string; key: string; value: string | { re: string } }[]
  continue?: boolean
  status?: number
  headers?: Record<string, string>
}
const config = JSON.parse(await readFile(configPath, "utf8")) as { version: 3; routes: Route[] }
const acceptsMarkdown = [
  {
    type: "header",
    key: "accept",
    value: { re: ".*[Tt][Ee][Xx][Tt]/(?:[Xx]-)?[Mm][Aa][Rr][Kk][Dd][Oo][Ww][Nn].*" },
  },
]
const reading = ["GET", "HEAD"]
const route404 = config.routes.findIndex((route) => route.status === 404)
if (route404 < 0) throw new Error("The deployment must include an HTML 404 handler.")
config.routes[route404].headers = { vary: "Accept" }
config.routes.splice(
  route404,
  0,
  {
    src: "^/index\\.md$",
    dest: "/__docs_sdk_public?__docs_missing=1&__docs_markdown=" + home.route.slice(1, -1),
    methods: reading,
  },
  {
    src: "^/(.+)\\.md$",
    dest: "/__docs_sdk_public?__docs_missing=1&__docs_markdown=$1",
    methods: reading,
  },
  {
    src: "^/.*$",
    dest: "/__docs_sdk_public?__docs_missing=1",
    methods: reading,
    has: acceptsMarkdown,
  },
)
config.routes.unshift(
  {
    src: "^/llms\\.txt$",
    continue: true,
    headers: {
      link: indexes
        .map(({ path }) => "<" + path + '>; rel="related"; type="text/plain"')
        .join(", "),
    },
  },
  {
    src: "^/$",
    dest: "/agent.json",
    methods: reading,
    has: [{ type: "query", key: "mode", value: "agent" }],
  },
  {
    src: "^(/api(?:/.*)?)$",
    dest: "/__docs_sdk_public?__docs_api_path=$1",
  },
  {
    src: "^/(?:index\\.html)?$",
    continue: true,
    headers: {
      vary: "Accept",
      link: '</openapi.json>; rel="service-desc", </developers/>; rel="service-doc", </.well-known/api-catalog>; rel="api-catalog"',
    },
  },
  {
    src: "^/(?:index\\.html)?$",
    dest: "/__docs_sdk_markdown?__docs_route=" + home.route,
    methods: reading,
    has: acceptsMarkdown,
  },
  {
    src: "^/assets/[^/]+-[A-Za-z0-9_-]{8,64}\\.(?:css|js|woff2)$",
    continue: true,
    headers: { "cache-control": "public, max-age=31536000, immutable" },
  },
  {
    src: "^/(?:content/.*|agent-instructions|api-versioning|\\.well-known/agent-skills/.*)\\.md$",
    continue: true,
    headers: { "content-type": "text/markdown; charset=utf-8" },
  },
  {
    src: "^/\\.well-known/api-catalog$",
    continue: true,
    headers: { "content-type": "application/linkset+json" },
  },
)
await writeFile(configPath, JSON.stringify(config, null, 2) + "\n")
