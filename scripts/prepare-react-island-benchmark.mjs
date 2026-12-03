import { execFileSync } from "node:child_process"
import { cp, mkdir, readFile, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"

const [checkout, port] = process.argv.slice(2)
if (!checkout || !port)
  throw new Error("Usage: node scripts/prepare-react-island-benchmark.mjs <checkout> <port>")

const repo = resolve(checkout)
const root = join(repo, ".docs-sdk", "island-benchmark-react")
await mkdir(root, { recursive: true })
const starter = join(repo, "packages", "create", "hosts", "react")
for (const file of ["build.mjs", "client.mjs", "page.mjs"])
  await cp(join(starter, file), join(root, file))
const host = await readFile(join(starter, "server.mjs"), "utf8")
const assets = `const asset = assets.get(pathname)
    const published = resources?.[pathname.slice(1)]
    if (published && pathname.startsWith("/resource-assets/")) {
      const type = contentTypes.get(extname(pathname)) ?? "application/octet-stream"
      return response.writeHead(200, { "content-type": type, "cache-control": "public, max-age=3600" })
        .end(Buffer.from(published.base64, "base64"))
    }`
if (
  !host.includes("const asset = assets.get(pathname)") ||
  !host.includes("context: contexts?.[document.key]")
)
  throw new Error("React host template changed. Review how it serves the preview publication.")
await writeFile(
  join(root, "server.mjs"),
  host
    .replace(
      "manifest, documents, search, contexts }",
      "manifest, documents, search, contexts, resources }",
    )
    .replace("const asset = assets.get(pathname)", assets)
    .replace(
      "context: contexts?.[document.key]",
      'context: contexts?.[document.key], resourceBase: ""',
    ),
)

const next = join(repo, "examples", "next")
const guide = join(root, "content", "pages", "guide")
await mkdir(guide, { recursive: true })
await cp(join(next, "content", "profiles"), join(root, "content", "profiles"), { recursive: true })
await cp(join(next, "content", "pages", "guide", "profiles.mdx"), join(guide, "profiles.mdx"))
try {
  await cp(
    join(next, "content", "pages", "guide", "profile-variants.mdx"),
    join(guide, "profile-variants.mdx"),
  )
} catch (error) {
  if (error.code !== "ENOENT") throw error
}
await writeFile(
  join(guide, "static.md"),
  "# Static guide\n\nRead without interactive examples.\n\n[Build profiles](/guide/profiles/)\n",
)
// Reuse the exact profile declarations of the Next fixture, including its Context values.
const config = await readFile(join(next, "docs.config.ts"), "utf8")
const style = config.slice(config.indexOf("const style ="), config.indexOf("const example ="))
const providers = config.slice(config.indexOf("  providers:"), config.indexOf("  collections:"))
if (!style.includes("esbuildBuildProfile") || !providers.includes("profile-fixture"))
  throw new Error(
    "Next fixture changed. Review the profile declarations shared with this consumer.",
  )
await writeFile(
  join(root, "docs.config.ts"),
  `import { defineContext } from "@docs-sdk-dev/core/context"
import { resourceProvider } from "@docs-sdk-dev/core/resources"
import { defineBuildProfile, esbuildBuildProfile } from "@docs-sdk-dev/next/build-profile"
${style}
export default {
  context: defineContext({ keys: [style], preferences: [style], grants: {
    Tabs: { read: [style.id], write: [style.id] },
  } }),
${providers}
}
`,
)
const env = { ...process.env, NODE_ENV: "production", PORT: port }
const run = (...args) => execFileSync(process.execPath, args, { cwd: root, env, stdio: "inherit" })
run(join(repo, "packages", "cli", "dist", "cli.js"), "prepare-web")
run("build.mjs")
run("server.mjs")
