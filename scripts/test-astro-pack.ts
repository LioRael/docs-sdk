import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { cp, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises"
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
  assert.match(markdown, /Choose the output directory/)
  assert.equal(await readFile(join(project, "dist/checklist.txt"), "utf8"), "Pack batteries.\n")
} finally {
  await rm(scratch, { recursive: true, force: true })
}
