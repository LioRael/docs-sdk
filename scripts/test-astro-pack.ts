import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { cp, mkdtemp, readFile, readdir, realpath, rm, stat, writeFile } from "node:fs/promises"
import { once } from "node:events"
import { createServer } from "node:net"
import { setTimeout as delay } from "node:timers/promises"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { basename, join, resolve } from "node:path"
import { installPacked, packedRelease } from "./packed-install.js"

const scratch = await mkdtemp(join(await realpath(tmpdir()), "docs-astro-installed-"))
try {
  const archives = new Map(packedRelease(scratch).map(({ name, file }) => [name, file]))
  const project = join(scratch, "astro")
  const generated = new Set(["node_modules", "dist", ".astro", ".docs-sdk"])
  await cp(resolve("examples/astro"), project, {
    recursive: true,
    filter: (file) => !generated.has(basename(file)),
  })
  const pkg = join(project, "package.json")
  const manifest = JSON.parse(await readFile(pkg, "utf8")) as {
    dependencies: Record<string, string>
  }
  for (const name of ["astro", "react", "vite", "node", "web", "reader", "core", "linker"]) {
    const specifier = "@docs-sdk-dev/" + name
    const archive = archives.get(specifier)
    assert.ok(archive, "Missing release archive for " + specifier)
    manifest.dependencies[specifier] = "file:" + archive
  }
  await writeFile(pkg, JSON.stringify(manifest, null, 2) + "\n")
  installPacked(project, archives)
  const installed = createRequire(pkg)
  assert.ok(installed.resolve("@docs-sdk-dev/astro").startsWith(join(project, "node_modules")))
  for (const dependency of ["next", "@docs-sdk-dev/site"]) {
    assert.throws(() => installed.resolve(dependency), { code: "MODULE_NOT_FOUND" })
  }
  execFileSync(process.execPath, [join(project, "node_modules/astro/bin/astro.mjs"), "build"], {
    cwd: project,
    env: { ...process.env, DOCS_ASTRO_OUTPUT: "static", ASTRO_TELEMETRY_DISABLED: "1" },
    stdio: "inherit",
  })
  const html = await readFile(join(project, "dist/guide/install/index.html"), "utf8")
  const markdown = await readFile(join(project, "dist/markdown/guide/install.txt"), "utf8")
  assert.match(html, /<h1[^>]*>Installation<\/h1>/)
  assert.match(html, /https:\/\/example.test\/handbook\/guide\/install\//)
  assert.doesNotMatch(html, /<astro-island|<script\b(?!\s+type="application\/ld\+json")/)
  const sessionHtml = await readFile(
    join(project, "dist/guide/document-session/index.html"),
    "utf8",
  )
  const componentUrl = /<astro-island[^>]*component-url="\/handbook\/(_astro\/[^"]+\.js)"/.exec(
    sessionHtml,
  )?.[1]
  assert.ok(componentUrl, "The packed Astro document session must emit a client island.")
  assert.ok((await stat(join(project, "dist", componentUrl))).isFile())
  assert.match(markdown, /Choose the output directory/)
  const agent = JSON.parse(
    await readFile(join(project, "dist/agent/guide/install.json"), "utf8"),
  ) as { buildRevision: string; markdown: string }
  assert.match(agent.buildRevision, /^[a-f0-9]{64}$/)
  assert.match(agent.markdown, /Choose the output directory/)
  assert.equal(await readFile(join(project, "dist/checklist.txt"), "utf8"), "Pack batteries.\n")

  const files = (
    await readdir(join(project, "node_modules"), { recursive: true, withFileTypes: true })
  ).filter((file) => file.isFile())
  let installedBytes = 0
  for (const file of files) installedBytes += (await stat(join(file.parentPath, file.name))).size
  console.log(
    JSON.stringify({
      installedBytes,
      installedPackageManifests: files.filter(
        ({ name, parentPath }) =>
          name === "package.json" && /[\/]node_modules[\/](?:@[^/]+[\/])?[^/]+$/.test(parentPath),
      ).length,
    }),
  )

  const protectedText = "The private field calibration is enabled."
  await writeFile(
    join(project, "docs/content/pages/guide/member.md"),
    "---\naccess: member\n---\n# Field calibration\n\n" + protectedText + "\n",
  )
  const env = {
    ...process.env,
    ASTRO_TELEMETRY_DISABLED: "1",
    DOCS_ASTRO_PRIVATE: "1",
    DOCS_ASTRO_OUTPUT: "server",
  }
  execFileSync(process.execPath, [join(project, "node_modules/astro/bin/astro.mjs"), "build"], {
    cwd: project,
    env,
    stdio: "inherit",
  })
  const probe = createServer().listen(0, "127.0.0.1")
  await once(probe, "listening")
  const address = probe.address()
  assert.ok(address && typeof address !== "string")
  await new Promise<void>((done, reject) =>
    probe.close((error) => (error ? reject(error) : done())),
  )
  const node = spawn(process.execPath, [join(project, "dist/server/entry.mjs")], {
    cwd: project,
    env: { ...env, HOST: "127.0.0.1", PORT: String(address.port) },
    stdio: "inherit",
  })
  const closed = once(node, "exit")
  try {
    const origin = `http://127.0.0.1:${address.port}/handbook`
    let available = false
    for (let attempt = 0; attempt < 100 && node.exitCode === null; attempt++) {
      const response = await fetch(origin + "/guide/install/").catch(() => undefined)
      if (response?.ok) {
        await response.text()
        available = true
        break
      }
      await delay(100)
    }
    assert.ok(available, "The packed Astro production server did not open its public guide.")
    const route = origin + "/guide/member/"
    const denied = await fetch(route)
    assert.equal(denied.status, 404)
    assert.equal(denied.headers.get("cache-control"), "private, no-store")
    assert.ok(!(await denied.text()).includes(protectedText))
    const headers = { cookie: "field-session=member" }
    const allowed = await fetch(route, { headers })
    assert.equal(allowed.status, 200)
    assert.ok((await allowed.text()).includes(protectedText))
    const agentRoute = origin + "/agent/guide/member.json"
    const deniedAgent = await fetch(agentRoute)
    assert.equal(deniedAgent.status, 404)
    assert.equal(deniedAgent.headers.get("cache-control"), "private, no-store")
    const allowedAgent = await fetch(agentRoute, { headers })
    assert.equal(allowedAgent.status, 200)
    assert.equal(allowedAgent.headers.get("cache-control"), "private, no-store")
    assert.match((await allowedAgent.json()).markdown, /private field calibration/)
    const search = await fetch(origin + "/search.json?q=calibration", { headers })
    assert.match(await search.text(), /Field calibration/)
  } finally {
    if (node.exitCode === null) node.kill()
    await closed
  }
} finally {
  await rm(scratch, { recursive: true, force: true })
}
