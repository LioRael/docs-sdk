import assert from "node:assert/strict"
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"

interface InstalledExtensionTest {
  scratch: string
  compiler: string
  installSdk(root: string, names: string[]): unknown
  run(command: string, args: string[], cwd: string): string
}

export async function testInstalledExtension({
  scratch,
  compiler,
  installSdk,
  run,
}: InstalledExtensionTest) {
  const author = join(scratch, "extension-author")
  const consumer = join(scratch, "extension-consumer")
  const marker = join(scratch, "extension-executed")
  await mkdir(author)
  await mkdir(consumer)
  await writeFile(
    join(author, "package.json"),
    JSON.stringify({
      name: "@docs-sdk-test/release-notes",
      version: "1.2.0",
      type: "module",
      files: ["dist"],
      exports: { ".": "./dist/index.js", "./client": "./dist/client.js" },
      peerDependencies: { "@docs-sdk-dev/core": "^0.3.0" },
      devDependencies: { "@types/node": "22.20.5" },
    }),
  )
  await writeFile(join(consumer, "package.json"), JSON.stringify({ private: true, type: "module" }))
  installSdk(author, ["reader", "core"])
  installSdk(consumer, ["reader", "core", "cli", "linker", "node", "site", "solid", "web"])
  const authorManifest = join(author, "package.json")
  const metadata = JSON.parse(await readFile(authorManifest, "utf8"))
  delete metadata.dependencies
  await writeFile(authorManifest, JSON.stringify(metadata))
  await writeFile(
    join(author, "index.ts"),
    `
    import { writeFileSync } from "node:fs"
    import { defineComponent, source } from "@docs-sdk-dev/core"
    import { defineCollection, defineTemplate } from "@docs-sdk-dev/core/authoring"
    import { defineExtension } from "@docs-sdk-dev/core/extensions"
    const marker = process.env.DOCS_PACK_EXTENSION_MARKER
    if (marker) writeFileSync(marker, "trusted build activation")
    export const baseTemplate = defineTemplate<{ release: string }>({
      id: "release-base", source: "@docs-sdk-test/release-notes",
      sections: { release: ({ data }) => "Release " + data.release },
    })
    const releaseBadge = defineComponent({
      name: "ReleaseBadge",
      web: source.packageModule("@docs-sdk-test/release-notes/client"),
      activation: "interaction",
      markdown: ({ children }) => children,
    })
    export function releaseNotes(instance: string) {
      return defineExtension({
        id: "fixtures/release-notes", version: "1.2.0", sdk: "^0.3.0", instance,
        components: [releaseBadge], templates: [baseTemplate],
        collections: [defineCollection({
          id: instance, scope: "releases", template: baseTemplate,
          load: () => {
            if (!process.env.DOCS_PACK_EXTENSION_SERVER_PROOF) throw Error("Expected producer environment")
            return [{ id: instance, title: instance, data: { release: instance } }]
          },
        })],
      })
    }
  `,
  )
  await writeFile(
    join(author, "client.ts"),
    'export default function ReleaseBadge() { return "installed-release-island-marker" }',
  )
  run(
    process.execPath,
    [
      compiler,
      "--target",
      "es2022",
      "--module",
      "nodenext",
      "--strict",
      "--types",
      "node",
      "--declaration",
      "--outDir",
      "dist",
      "index.ts",
      "client.ts",
    ],
    author,
  )
  const [packed] = Object.values<{ filename: string }>(
    JSON.parse(run("npm", ["pack", "--json", "--pack-destination", scratch], author)),
  )
  run("npm", ["install", "--no-audit", "--no-fund", join(scratch, packed!.filename)], consumer)
  const page = join(consumer, "content/pages/index.mdx")
  const first = join(consumer, "content/extensions/stable.extension.ts")
  const second = join(consumer, "content/extensions/beta.extension.ts")
  const local = join(consumer, "content/pages/local.template.ts")
  const localPage = join(consumer, "content/pages/local-release.doc.json")
  const starter = "# Installed consumer\n"
  const activation = 'import { releaseNotes } from "@docs-sdk-test/release-notes"\n'
  for (const directory of ["content/pages", "content/extensions"])
    await mkdir(join(consumer, directory), { recursive: true })
  await writeFile(page, starter)
  const command = join(consumer, "node_modules/.bin/docs")
  const output = (...segments: string[]) => join(consumer, "dist/site", ...segments)
  const build = () => JSON.parse(run(command, ["build"], consumer))
  const serverProof = "producer-secret-should-never-be-published"
  process.env.DOCS_PACK_EXTENSION_MARKER = marker
  process.env.DOCS_PACK_EXTENSION_SERVER_PROOF = serverProof
  try {
    assert.equal(build().documents, 1)
    await assert.rejects(readFile(marker), { code: "ENOENT" })
    await writeFile(first, activation + 'export default releaseNotes("stable")\n')
    await writeFile(second, activation + 'export default releaseNotes("beta")\n')
    await writeFile(
      local,
      `
      import { defineTemplate } from "@docs-sdk-dev/core/authoring"
      import { baseTemplate } from "@docs-sdk-test/release-notes"
      export default defineTemplate({ extends: baseTemplate, sections: { install: "Use the stable release." } })
    `,
    )
    await writeFile(
      localPage,
      JSON.stringify({
        kind: "template",
        title: "Local release",
        template: "local",
        data: { release: "installed" },
      }),
    )
    await writeFile(page, starter + "\n<ReleaseBadge>Portable badge</ReleaseBadge>\n")
    assert.equal(build().documents, 4)
    assert.equal(await readFile(marker, "utf8"), "trusted build activation")
    assert.match(
      await readFile(output("content", "releases", "stable", "index.md"), "utf8"),
      /Release stable/,
    )
    const manifest = JSON.parse(await readFile(output("manifest.json"), "utf8"))
    assert.deepEqual(
      manifest.extensions.map((extension: { instance: string }) => extension.instance),
      ["beta", "stable"],
    )
    const chunkNames = await readdir(output("assets"))
    const scripts = (
      await Promise.all(
        chunkNames
          .filter((name) => name.endsWith(".js"))
          .map((name) => readFile(output("assets", name), "utf8")),
      )
    ).join("\n")
    assert.match(scripts, /installed-release-island-marker/)
    assert.doesNotMatch(
      scripts,
      /DOCS_PACK_EXTENSION_SERVER_PROOF|producer-secret-should-never-be-published/,
    )
    assert.doesNotMatch(JSON.stringify(manifest), /producer-secret-should-never-be-published/)
    await rm(second)
    assert.equal(build().documents, 3)
    await assert.rejects(readFile(output("releases", "beta", "index.html")), { code: "ENOENT" })
    await rm(first)
    await rm(local)
    await rm(localPage)
    await writeFile(page, starter)
    await rm(marker)
    assert.equal(build().documents, 1)
    await assert.rejects(readFile(marker), { code: "ENOENT" })
  } finally {
    delete process.env.DOCS_PACK_EXTENSION_MARKER
    delete process.env.DOCS_PACK_EXTENSION_SERVER_PROOF
  }
  console.log(
    "Verified installed external extension activation, two instances, template reuse, separate client entry, and removal.",
  )
}
