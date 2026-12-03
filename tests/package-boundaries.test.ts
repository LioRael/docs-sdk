import assert from "node:assert/strict"
import { readFile, readdir } from "node:fs/promises"
import { test } from "node:test"

interface Package {
  name: string
  dependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
  peerDependenciesMeta?: Record<string, { optional?: boolean }>
  bin?: Record<string, string>
}

test("package dependency edges preserve the standalone and framework boundaries", async () => {
  const entries = await readdir("packages", { withFileTypes: true })
  const packages = new Map<string, Package>()
  for (const entry of entries.filter((item) => item.isDirectory())) {
    const manifest: Package = JSON.parse(
      await readFile("packages/" + entry.name + "/package.json", "utf8"),
    )
    packages.set(manifest.name, manifest)
  }

  function dependencies(name: string, path: string[] = []): Set<string> {
    assert.ok(!path.includes(name), "Dependency cycle: " + [...path, name].join(" → "))
    const pkg = packages.get(name)
    const edges = [
      ...Object.keys(pkg?.dependencies ?? {}),
      ...Object.keys(pkg?.peerDependencies ?? {}).filter(
        (dependency) => !pkg?.peerDependenciesMeta?.[dependency]?.optional,
      ),
    ]
    return new Set(
      edges.flatMap((dependency) => [dependency, ...dependencies(dependency, [...path, name])]),
    )
  }

  const prefix = "@docs-sdk-dev/"
  const check = (name: string, forbidden: readonly string[]) => {
    const installed = dependencies(prefix + name)
    for (const dependency of forbidden)
      assert.equal(installed.has(dependency), false, name + " installs " + dependency)
  }
  for (const name of packages.keys()) dependencies(name)
  assert.equal(dependencies(prefix + "reader").size, 0)
  check("core", ["react", "solid-js", "next", "vite", "@ui-sdk/core"])
  check("web", ["react", "solid-js", "next", "vite", prefix + "node"])
  check("solid", ["react", "next", "vite", prefix + "site", prefix + "node"])
  check("react", ["solid-js", "next", "vite", prefix + "site", prefix + "node"])
  check("next", ["solid-js", "vite", prefix + "site", prefix + "cli"])
  check("site", ["react", "next", prefix + "cli"])
  check("cli", ["vite", "react", "solid-js", prefix + "site"])
  assert.deepEqual(
    [...packages.values()].filter((pkg) => pkg.bin?.docs).map((pkg) => pkg.name),
    [prefix + "cli"],
  )
})

test("Web entry points contain no framework runtime imports", async () => {
  const directory = "packages/web/dist"
  const frameworkImport =
    /(?:\bfrom\s+|\bimport\s*(?:\(\s*)?)["'](?:solid-js|@solidjs\/web|react(?:-dom)?|next|@ui-sdk\/(?:solid|react))(?=\/|["'])/
  const entries = await readdir(directory)
  for (const entry of entries.filter((name) => name.endsWith(".js"))) {
    assert.doesNotMatch(await readFile(directory + "/" + entry, "utf8"), frameworkImport, entry)
  }
})
