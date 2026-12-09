import assert from "node:assert/strict"
import { readFile, readdir } from "node:fs/promises"
import { SourceMap } from "node:module"
import { test } from "node:test"
import { dirname, isAbsolute, join, relative, resolve } from "node:path"
import ts from "typescript"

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

test("Node exposes only named workspace host capabilities", async () => {
  const { exports }: { exports: Record<string, unknown> } = JSON.parse(
    await readFile("packages/node/package.json", "utf8"),
  )
  assert.deepEqual(
    Object.keys(exports)
      .filter((key) => key.startsWith("./internal/"))
      .sort(),
    [
      "artifacts",
      "authoring",
      "build-phases",
      "deployment",
      "docs-host",
      "mcp",
      "project",
      "project-inputs",
      "publication",
      "registry",
      "site-build",
      "web-build",
      "web-serving",
    ].map((name) => "./internal/" + name),
  )
})

const sdk = "@docs-sdk-dev/"
const removedSubpaths = [
  sdk + "web",
  sdk + "react",
  sdk + "react/validation",
  sdk + "solid/agent",
  sdk + "solid/anchor-navigation",
  sdk + "solid/content/reference",
  sdk + "solid/island-adapter",
  sdk + "solid/publication",
  sdk + "solid/scroll-spy",
  sdk + "core/document-reader",
  sdk + "core/collection",
  sdk + "core/reader",
  sdk + "cli/config",
  sdk + "cli/git-source",
  sdk + "next/config",
  sdk + "node/internal/source-session",
  sdk + "node/internal/build",
  sdk + "node/internal/web-publication",
  sdk + "node/internal/island-runtime",
  sdk + "framework-solid",
  sdk + "site-solid",
  sdk + "solid/legacy-site",
  sdk + "solid/theme-definition",
  sdk + "solid/workbench",
]

function packageName(specifier: string) {
  return specifier
    .split("/")
    .slice(0, specifier.startsWith("@") ? 2 : 1)
    .join("/")
}

async function importGraph(directory: string, allowAssetImport: boolean) {
  const graph = new Map<string, string[]>()
  for (const entry of await readdir(directory, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.[jt]sx?$/.test(entry.name)) continue
    const file = join(entry.parentPath, entry.name)
    const source = ts.createSourceFile(
      file,
      await readFile(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    )
    const imports: string[] = []
    function visit(node: ts.Node) {
      let specifier: ts.Expression | undefined
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
        specifier = node.moduleSpecifier
      } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
        specifier = node.argument.literal as ts.Expression
      } else if (
        ts.isCallExpression(node) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          (ts.isIdentifier(node.expression) && node.expression.text === "require"))
      ) {
        specifier = node.arguments[0]
      }
      if (specifier) {
        if (ts.isStringLiteralLike(specifier)) imports.push(specifier.text)
        else
          assert.ok(
            allowAssetImport &&
              /^resource-preview\.[jt]s$/.test(entry.name) &&
              (specifier.getText(source) === "entry" ||
                specifier.getText(source) === "assetUrl(resource.entry)") &&
              ["@vite-ignore", "webpackIgnore: true", "turbopackIgnore: true"].every((hint) =>
                specifier.getFullText(source).includes(hint),
              ),
            "Computed module specifier in " + file + ": " + specifier.getText(source),
          )
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
    graph.set(resolve(file), imports)
  }
  return graph
}

test("source and emitted imports respect framework and host boundaries", async () => {
  const builds = {
    reader: [sdk, "vite", "react", "react-dom", "solid-js", "next", "@ui-sdk/"],
    web: [
      sdk + "node",
      sdk + "site",
      sdk + "solid",
      sdk + "react",
      "vite",
      "solid-js",
      "@solidjs/web",
      "react",
      "react-dom",
      "next",
      "@ui-sdk/solid",
      "@ui-sdk/react",
    ],
    solid: [
      sdk + "site",
      sdk + "node",
      sdk + "cli",
      sdk + "vite",
      "vite",
      "next",
      "react",
      "react-dom",
    ],
    react: [
      sdk + "site",
      sdk + "node",
      sdk + "cli",
      sdk + "vite",
      "vite",
      "next",
      "solid-js",
      "@solidjs/web",
    ],
    next: [
      sdk + "site",
      sdk + "solid",
      sdk + "cli",
      sdk + "vite",
      "vite",
      "solid-js",
      "@solidjs/web",
    ],
  }
  for (const [name, forbidden] of Object.entries(builds)) {
    for (const stage of ["src", "dist"]) {
      const directory = resolve("packages", name, stage)
      const graph = await importGraph(directory, name === "web")
      for (const [source, imports] of graph) {
        for (const specifier of imports) {
          assert.ok(
            !removedSubpaths.includes(specifier),
            source + " imports retired API " + specifier,
          )
          if (specifier.startsWith(".")) {
            const target = relative(directory, resolve(dirname(source), specifier))
            assert.ok(
              !target.startsWith("..") && !isAbsolute(target),
              source + " imports " + specifier,
            )
          }
          assert.ok(
            !forbidden.some((prefix) =>
              prefix.endsWith("/")
                ? specifier.startsWith(prefix)
                : packageName(specifier) === prefix,
            ),
            source + " imports " + specifier,
          )
          if (name === "web" && stage === "dist" && source.endsWith(".js"))
            assert.notEqual(specifier, sdk + "core", source + " uses the authoring compiler entry")
          if (name === "reader" && !/^node\.(?:d\.)?[jt]s$/.test(source.split("/").at(-1)!))
            assert.ok(specifier.startsWith("."), source + " imports " + specifier)
        }
      }
      if (stage === "dist" && (name === "react" || name === "next")) {
        const visited = new Set<string>()
        function visitClient(file: string) {
          if (visited.has(file)) return
          visited.add(file)
          assert.doesNotMatch(file, /\/(?:server|build|publication)\.js$/)
          for (const specifier of graph.get(file) ?? []) {
            assert.doesNotMatch(
              specifier,
              /^(?:node:|@docs-sdk-dev\/(?:node|reader\/node)(?:\/|$))/,
            )
            if (specifier.startsWith(".")) visitClient(resolve(dirname(file), specifier))
          }
        }
        visitClient(join(directory, "client.js"))
      }
    }
  }
})

test("retired subpaths and names are absent from package resolution and declarations", async () => {
  for (const specifier of removedSubpaths)
    await assert.rejects(import(specifier), {
      code:
        specifier === sdk + "framework-solid" || specifier === sdk + "site-solid"
          ? "ERR_MODULE_NOT_FOUND"
          : "ERR_PACKAGE_PATH_NOT_EXPORTED",
    })

  const symbols = new Map([
    [
      "core/dist/index.d.ts",
      [
        "createReader",
        "openPinnedReader",
        "createSemanticLoader",
        "defineTemplate",
        "defineDocument",
        "defineContext",
        "defineCollection",
        "ContentProvider",
        "ProviderReceipt",
      ],
    ],
    ["core/dist/theme.d.ts", ["defineTheme"]],
    ["web/dist/context-bridge.d.ts", ["browserContextStorage"]],
    ["reader/dist/index.d.ts", ["LegacyHeadingRanges"]],
    ["site/dist/index.d.ts", ["SiteTheme"]],
    ["site/dist/config.d.ts", ["defineTheme"]],
    [
      "solid/dist/index.d.ts",
      ["buildSite", "searchFiles", "legacyWorkbench", "SiteTheme", "createDocsRuntime"],
    ],
    [
      "react/dist/server.d.ts",
      [
        "createDocsRuntime",
        "createDocumentPresenter",
        "createPublishedDocumentPresenter",
        "createCompiledPublication",
      ],
    ],
    ["solid/dist/theme.d.ts", ["defineSolidTheme"]],
  ])
  const program = ts.createProgram(
    [...symbols.keys()].map((file) => "packages/" + file),
    {
      skipLibCheck: true,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      module: ts.ModuleKind.ESNext,
    },
  )
  const checker = program.getTypeChecker()
  for (const [file, names] of symbols) {
    const source = program.getSourceFile("packages/" + file)!
    const exported = checker.getExportsOfModule(checker.getSymbolAtLocation(source)!)
    for (const name of names)
      assert.ok(!exported.some((symbol) => symbol.name === name), file + " exports " + name)
  }
})

test("the public entry points and declaration signatures match the reviewed snapshot", async () => {
  const { frameworkApiSnapshot, committedFrameworkApiSnapshot } =
    await import("../scripts/framework-api-snapshot.ts")
  assert.deepEqual(
    JSON.parse(await frameworkApiSnapshot()),
    JSON.parse(await committedFrameworkApiSnapshot()),
    "Review the public API change and regenerate with node --import tsx scripts/framework-api-snapshot.ts --write",
  )
})

test("React and Next client entries keep their directive prologues", async () => {
  for (const pkg of ["react", "next"]) {
    const sources = await readdir(`packages/${pkg}/src`)
    for (const file of sources.filter((name) => name.endsWith(".ts"))) {
      const source = await readFile(`packages/${pkg}/src/${file}`, "utf8")
      if (!/^["']use client["']/.test(source)) continue
      const output = await readFile(`packages/${pkg}/dist/${file.replace(/\.ts$/, ".js")}`, "utf8")
      assert.match(output, /^["']use client["']/, file)
    }
  }
})

test("Solid server and browser source maps trace declarations back to the authored TSX", async () => {
  const source = await readFile("packages/solid/src/document.tsx", "utf8")
  const authored = source.split("\n")
  const marker = "function useCurrentDocument("
  const originalLine = authored.findIndex((line) => line.includes(marker))
  assert.ok(originalLine >= 0)
  for (const file of ["document.js", "document.browser.js"]) {
    const path = join("packages/solid/dist", file)
    const code = await readFile(path, "utf8")
    const generated = code.split("\n")
    const generatedLine = generated.findIndex((line) => line.includes(marker))
    assert.ok(generatedLine >= 0)
    assert.ok(code.trimEnd().endsWith(`//# sourceMappingURL=${file}.map`))
    const payload = JSON.parse(await readFile(path + ".map", "utf8")) as ConstructorParameters<
      typeof SourceMap
    >[0]
    assert.deepEqual(payload.sourcesContent, [source])
    assert.equal(payload.file, file)
    const entry = new SourceMap(payload).findEntry(
      generatedLine,
      generated[generatedLine]!.indexOf("useCurrentDocument"),
    )
    assert.ok("originalSource" in entry)
    assert.equal(entry.originalSource, "../src/document.tsx")
    assert.equal(entry.originalLine, originalLine)
    assert.equal(entry.originalColumn, 16)
  }
})
