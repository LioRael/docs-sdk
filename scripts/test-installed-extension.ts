import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { createServer } from "node:http"
import { text } from "node:stream/consumers"
import { promisify } from "node:util"
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"

interface InstalledExtensionTest {
  scratch: string
  compiler: string
  sdkVersion: string
  installSdk(root: string, names: string[]): unknown
  run(command: string, args: string[], cwd: string): string
}

const fixtureName = "docs-sdk-test-release-notes"

async function testRegistry(scratch: string) {
  const versions: Record<string, unknown> = {}
  const tags: Record<string, string> = {}
  const tarballs = new Map<string, Buffer>()
  const server = createServer(async (request, response) => {
    const path = new URL(request.url!, "http://127.0.0.1").pathname
    if (path === "/" + fixtureName && request.method === "PUT") {
      if (request.headers.authorization !== "Bearer docs-sdk-local-test") {
        response.writeHead(401).end()
        return
      }
      const publication = JSON.parse(await text(request)) as {
        versions: Record<string, unknown>
        "dist-tags": Record<string, string>
        _attachments: Record<string, { data: string }>
      }
      Object.assign(versions, publication.versions)
      Object.assign(tags, publication["dist-tags"])
      for (const [file, { data }] of Object.entries(publication._attachments))
        tarballs.set("/" + fixtureName + "/-/" + file, Buffer.from(data, "base64"))
      response.writeHead(201, { "content-type": "application/json" }).end('{"ok":true}')
    } else if (path === "/" + fixtureName && request.method === "GET")
      response
        .writeHead(200, { "content-type": "application/json" })
        .end(JSON.stringify({ name: fixtureName, versions, "dist-tags": tags }))
    else if (request.method === "GET" && tarballs.has(path)) response.end(tarballs.get(path))
    else response.writeHead(404).end()
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()
  assert.ok(address && typeof address !== "string")
  const host = "127.0.0.1:" + address.port
  const config = join(scratch, "fixture-registry.npmrc")
  await writeFile(config, "//" + host + "/:_authToken=docs-sdk-local-test\n")
  return {
    npm(args: string[], cwd: string) {
      return promisify(execFile)(
        "npm",
        [
          ...args,
          "--registry",
          "http://" + host,
          "--userconfig",
          config,
          "--fetch-retries",
          "0",
          "--loglevel",
          "error",
        ],
        { cwd },
      )
    },
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      ),
  }
}

export async function testInstalledExtension({
  scratch,
  compiler,
  sdkVersion,
  installSdk,
  run,
}: InstalledExtensionTest) {
  const author = join(scratch, "extension-author")
  const consumer = join(scratch, "extension-consumer")
  const marker = join(scratch, "extension-executed")
  await mkdir(author)
  await mkdir(consumer)
  const authorManifest = join(author, "package.json")
  const metadata = {
    name: "docs-sdk-test-release-notes",
    version: "1.2.0",
    type: "module",
    files: ["dist"],
    exports: { ".": "./dist/index.js", "./client": "./dist/client.js" },
    peerDependencies: { "@docs-sdk-dev/core": sdkVersion },
    devDependencies: { "@types/node": "22.20.5" },
  }
  await writeFile(authorManifest, JSON.stringify(metadata))
  await writeFile(join(consumer, "package.json"), JSON.stringify({ private: true, type: "module" }))
  installSdk(author, ["reader", "core"])
  installSdk(consumer, ["reader", "core", "cli", "linker", "node", "site", "solid", "web"])
  // npm can replace a declared peer range when explicitly installing its local SDK tarball.
  await writeFile(authorManifest, JSON.stringify(metadata))
  await writeFile(
    join(author, "index.ts"),
    `import { defineSource } from "@docs-sdk-dev/core/sources"

    import { writeFileSync } from "node:fs"
    import { defineComponent, source } from "@docs-sdk-dev/core"
    import { defineCollection, defineTemplate } from "@docs-sdk-dev/core/authoring"
import { env, type SourceContext } from "@docs-sdk-dev/core/sources"
    import { defineExtension } from "@docs-sdk-dev/core/extensions"
    const marker = process.env.DOCS_PACK_EXTENSION_MARKER
    if (marker) writeFileSync(marker, "trusted build activation")
    export const baseTemplate = defineTemplate<{ release: string }>({
      id: "release-base", source: "docs-sdk-test-release-notes",
      sections: { release: ({ data }) => "Release " + data.release },
    })
    const releaseBadge = defineComponent({
      name: "ReleaseBadge",
      web: source.packageModule("docs-sdk-test-release-notes/client"),
      activation: "interaction",
      markdown: ({ children }) => children,
    })
    export function releaseNotes(instance: string) {
      return defineExtension({
        id: "fixtures/release-notes", version: "1.2.0", sdk: ${JSON.stringify(sdkVersion)}, instance,
        components: [releaseBadge], templates: [baseTemplate],
        skill: {
          package: "docs-sdk-test-release-notes",
          path: "dist/SKILL.md",
          tasks: ["Publish release notes"],
        },
        collections: [defineCollection({
          id: instance, scope: "releases", template: baseTemplate,
          from: defineSource({ load: (context: SourceContext) => {
            context.readSecret?.(env("DOCS_PACK_EXTENSION_SERVER_PROOF"))
            return { records: [{ id: instance, title: instance, data: { release: instance } }] }
          } }),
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
  const registry = await testRegistry(scratch)
  const installRelease = async (version: string) => {
    const [packed] = Object.values<{ filename: string }>(
      JSON.parse(run("npm", ["pack", "--json", "--pack-destination", scratch], author)),
    )
    await registry.npm(["publish", join(scratch, packed!.filename)], author)
    await registry.npm(
      ["install", "--no-audit", "--no-fund", "--ignore-scripts", fixtureName + "@" + version],
      consumer,
    )
  }
  await writeFile(join(author, "dist/SKILL.md"), "# Publish release notes\nUse releaseNotes.\n")
  const page = join(consumer, "content/pages/index.mdx")
  const first = join(consumer, "content/extensions/stable.extension.ts")
  const second = join(consumer, "content/extensions/beta.extension.ts")
  const local = join(consumer, "content/pages/local.template.ts")
  const localPage = join(consumer, "content/pages/local-release.doc.json")
  const starter = "# Installed consumer\n"
  const activation = 'import { releaseNotes } from "docs-sdk-test-release-notes"\n'
  for (const directory of ["content/pages", "content/extensions"])
    await mkdir(join(consumer, directory), { recursive: true })
  await writeFile(page, starter)
  const command = join(consumer, "node_modules/.bin/docs")
  const output = (...segments: string[]) => join(consumer, "dist/site", ...segments)
  type SkillsResult = { skills: { trust: string; version: string; markdown: string }[] }
  const build = () => JSON.parse(run(command, ["build"], consumer)) as { documents: number }
  const serverProof = "producer-secret-should-never-be-published"
  process.env.DOCS_PACK_EXTENSION_MARKER = marker
  process.env.DOCS_PACK_EXTENSION_SERVER_PROOF = serverProof
  try {
    await installRelease("1.2.0")
    assert.equal(build().documents, 1)
    assert.deepEqual(JSON.parse(run(command, ["skills"], consumer)).skills, [])
    await assert.rejects(readFile(marker), { code: "ENOENT" })
    await writeFile(first, activation + 'export default releaseNotes("stable")\n')
    await writeFile(second, activation + 'export default releaseNotes("beta")\n')
    await writeFile(
      local,
      `
      import { defineTemplate } from "@docs-sdk-dev/core/authoring"
      import { baseTemplate } from "docs-sdk-test-release-notes"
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
    const manifest = JSON.parse(await readFile(output("manifest.json"), "utf8")) as {
      extensions: { instance: string }[]
    }
    assert.deepEqual(
      manifest.extensions.map((extension) => extension.instance),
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
    const skill = (
      JSON.parse(
        run(command, ["skills", "fixtures/release-notes#stable", "--read"], consumer),
      ) as SkillsResult
    ).skills[0]
    assert.equal(skill.trust, "third-party-reference")
    assert.equal(skill.version, "1.2.0")
    assert.match(skill.markdown, /Use releaseNotes/)
    const explained = JSON.parse(
      run(command, ["explain", "extension:fixtures/release-notes#stable"], consumer),
    ) as { enabledBy: string; source: string }
    assert.equal(explained.enabledBy, "activation-file")
    assert.equal(explained.source, "content/extensions/stable.extension.ts")
    assert.equal(
      JSON.parse(run(command, ["explain", "/releases/stable/"], consumer)).origin,
      "generated",
    )
    const declarations = run(command, ["typegen", "--project"], consumer)
    assert.match(declarations, /fixtures\/release-notes#stable/)
    assert.match(declarations, /release-base/)
    assert.doesNotMatch(declarations, new RegExp(serverProof))
    await writeFile(join(consumer, "docs-project.d.ts"), declarations)
    await writeFile(
      join(consumer, "check.ts"),
      `
      import type { ComponentProps, DocumentId, ExtensionId, SectionId } from "./docs-project.js"
      import { releaseNotes } from "docs-sdk-test-release-notes"
      const enabled: ExtensionId = "fixtures/release-notes#stable"
      const document: DocumentId = "releases/stable"
      const section: SectionId<"releases/stable"> = "release"
      const props: ComponentProps<"ReleaseBadge"> = {}
      // @ts-expect-error A package-provided document must be in the current project.
      const missing: DocumentId = "releases/not-enabled"
      // @ts-expect-error The installed author's factory accepts string instance names.
      releaseNotes(1)
      void [enabled, document, section, props, missing]
    `,
    )
    run(
      process.execPath,
      [compiler, "--target", "es2022", "--module", "nodenext", "--strict", "--noEmit", "check.ts"],
      consumer,
    )
    const upgrade = join(author, "dist/index.js")
    await writeFile(upgrade, (await readFile(upgrade, "utf8")).replace("1.2.0", "1.3.0"))
    await writeFile(authorManifest, JSON.stringify({ ...metadata, version: "1.3.0" }))
    await writeFile(
      join(author, "dist/SKILL.md"),
      "# Publish release notes\nUse the upgraded package.\n",
    )
    await installRelease("1.3.0")
    const upgraded = (
      JSON.parse(
        run(command, ["skills", "fixtures/release-notes#stable", "--read"], consumer),
      ) as SkillsResult
    ).skills[0]
    assert.equal(upgraded.version, "1.3.0")
    assert.match(upgraded.markdown, /upgraded package/)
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
    assert.deepEqual(JSON.parse(run(command, ["skills"], consumer)).skills, [])
  } finally {
    await registry.close()
    delete process.env.DOCS_PACK_EXTENSION_MARKER
    delete process.env.DOCS_PACK_EXTENSION_SERVER_PROOF
  }
  console.log(
    "Verified independent npm registry publication, installation, activation, composition, project types, explanation, Skills, upgrade and removal.",
  )
}
