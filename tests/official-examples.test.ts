import test from "node:test"
import assert from "node:assert/strict"
import { execFile, execFileSync } from "node:child_process"
import { promisify } from "node:util"
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, relative, resolve } from "node:path"
import ts from "typescript"
import { capture, loadProject } from "@docs-sdk-dev/node"
import type { ExampleVariant } from "@docs-sdk-dev/core"
import themeValues from "../apps/web/content/pages/framework/value.js"
import { interpolateValues } from "../packages/core/src/values.js"
import { componentRegistry } from "../packages/core/src/components.js"
import { generateProjectDeclarations } from "../packages/node/src/project-symbols.js"

const run = promisify(execFile)
const codeBlock =
  /^```(ts|tsx|typescript|js|javascript|json)((?:[ \t]+(?:react|twoslash|docs-values|title="[^"\n]+"))*)[ \t]*\n([\s\S]*?)^```$/gm

async function installThemeRecipe(project: string, pages: string) {
  const theme = await readFile(join(pages, "pages/framework/theme-customization.md"), "utf8")
  const sources = new Map(
    Array.from(theme.matchAll(codeBlock), ([, , info, source]) => [
      info?.match(/title="([^"\n]+)"/)?.[1],
      source,
    ]),
  )
  const manifest = sources.get("package.json")
  const solid = sources.get("solid.mjs")
  const declaration = sources.get("solid.d.mts")
  const override = sources.get("site/theme.tsx")
  assert.ok(
    manifest && solid && declaration && override,
    "The theme recipe includes its package, entry, declaration and local override.",
  )
  const renderedManifest = interpolateValues(manifest, ({ kind, key, select }) => {
    assert.equal(kind, "value")
    assert.equal(key, "docsThemePeers")
    assert.ok(select === "solid" || select === "react")
    return themeValues.docsThemePeers[select]
  })
  const manifestObject: unknown = JSON.parse(renderedManifest)
  assert.deepEqual(
    (manifestObject as { peerDependencies: Record<string, string> }).peerDependencies,
    {
      "@docs-sdk-dev/solid": themeValues.docsThemePeers.solid,
      "@docs-sdk-dev/react": themeValues.docsThemePeers.react,
    },
  )
  const reactSource = (source: string) =>
    source
      .replace("@docs-sdk-dev/solid/theme", "@docs-sdk-dev/react/theme")
      .replaceAll("SolidDocsTheme", "ReactDocsTheme")
  const packageRoot = join(project, "reading-theme")
  await mkdir(packageRoot)
  await Promise.all([
    writeFile(join(packageRoot, "package.json"), renderedManifest),
    writeFile(join(packageRoot, "solid.mjs"), solid),
    writeFile(join(packageRoot, "solid.d.mts"), declaration),
    writeFile(join(packageRoot, "react.mjs"), reactSource(solid)),
    writeFile(join(packageRoot, "react.d.mts"), reactSource(declaration)),
  ])
  // npm 10 reports an array and npm 12 an object keyed by package name.
  const packs = Object.values<{ filename: string; name: string }>(
    JSON.parse(
      execFileSync("npm", ["pack", "--json", "--ignore-scripts", "--pack-destination", project], {
        cwd: packageRoot,
        encoding: "utf8",
      }),
    ),
  )
  assert.equal(packs.length, 1)
  const { filename, name } = packs[0]!
  assert.equal(name, "@acme/reading-theme")
  const installed = join(project, "node_modules", name)
  await mkdir(installed, { recursive: true })
  execFileSync("tar", ["-xzf", join(project, filename), "-C", installed, "--strip-components=1"])
  const react = join(project, "reading-theme.react.tsx")
  await writeFile(
    react,
    reactSource(override).replace("@acme/reading-theme/solid", "@acme/reading-theme/react"),
  )
  return react
}

test("official examples compile as consumers of the public packages", async () => {
  const pages = resolve("apps/web/content")
  const project = await mkdtemp(join(tmpdir(), "official-docs-examples-"))
  try {
    await mkdir(join(project, "node_modules"))
    const dependencies = await readdir(resolve("node_modules"))
    await Promise.all(
      dependencies
        .filter((name) => !name.startsWith(".") && name !== "@acme")
        .map((name) =>
          symlink(resolve("node_modules", name), join(project, "node_modules", name), "dir"),
        ),
    )
    const reactTheme = await installThemeRecipe(project, pages)
    const modules = new Set<string>()
    let projectTypes: string | undefined
    const reactModules = new Set([reactTheme])
    const paths = new Set<string>()
    const standalone = new Set<string>()
    for (const file of await readdir(pages, { recursive: true })) {
      if (!/\.mdx?$/.test(file)) continue
      const text = await readFile(join(pages, file), "utf8")
      for (const block of text.matchAll(codeBlock)) {
        const [, language, info = "", source] = block
        const line = text.slice(0, block.index).split("\n").length
        if (language === "json") {
          assert.doesNotThrow(() => JSON.parse(source!), file + ":" + line)
          continue
        }
        const imports = ts.preProcessFile(source!, true, true)
        const label = info.match(/title="([^"\n]+)"/)
        const title = label?.[1]
        const react =
          (label ? info.replace(label[0], "") : info).split(/\s+/).includes("react") ||
          /@jsxImportSource\s+react\b/.test(source!) ||
          imports.importedFiles.some(({ fileName }) =>
            /^(?:react(?:-dom)?|@docs-sdk-dev\/(?:react|next)|@ui-sdk\/react)(?:\/|$)/.test(
              fileName,
            ),
          )
        const ext =
          language === "tsx" ? "tsx" : ["js", "javascript"].includes(language!) ? "js" : "ts"
        const example = file.replaceAll("/", "-")
        const named = title && /^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:tsx?|jsx?)$/.test(title)
        const path = named
          ? join(project, example, title)
          : join(project, example + "-" + line + "." + ext)
        assert.ok(!paths.has(path), "Duplicate example file " + title + " in " + file)
        paths.add(path)
        if (
          !named &&
          imports.referencedFiles.length === 0 &&
          !imports.importedFiles.some(({ fileName }) => /^[./#]/.test(fileName))
        ) {
          // Identical standalone snippets in translated guides use the same compiler inputs.
          const key = JSON.stringify([react, ext, source])
          if (standalone.has(key)) continue
          standalone.add(key)
        }
        await mkdir(dirname(path), { recursive: true })
        await writeFile(path, source!)
        if (source?.includes('from "./docs.generated.js"')) {
          projectTypes ??= await generateProjectDeclarations(dirname(pages))
          await writeFile(join(dirname(path), "docs.generated.d.ts"), projectTypes)
        }
        const target = react ? reactModules : modules
        target.add(path)
      }
    }
    await assertCompilerOutputs(project, modules, reactModules)
  } finally {
    await rm(project, { recursive: true, force: true })
  }
})

test("registered native example source bundles compile from the disclosed files", async (t) => {
  const project = await mkdtemp(join(tmpdir(), "official-preview-sources-"))
  t.after(() => rm(project, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(project, "node_modules"), "dir")
  const styles = join(project, "styles.d.ts")
  await writeFile(styles, 'declare module "*.css" {}\n')
  const modules = new Set([styles])
  const reactModules = new Set([styles])
  await extractFrameworkSources(project, modules, reactModules)
  await assertCompilerOutputs(project, modules, reactModules)
})

/** Type-check both JSX flavors with the native compiler, which the declaration build already uses. */
async function assertCompilerOutputs(
  project: string,
  modules: Set<string>,
  reactModules: Set<string>,
) {
  assert.ok(modules.size > 0)
  const compilerOptions = {
    module: "esnext",
    moduleResolution: "bundler",
    target: "es2023",
    skipLibCheck: true,
    strict: true,
    noEmit: true,
    allowJs: true,
    checkJs: true,
    jsx: "preserve",
    jsxImportSource: "@solidjs/web",
    moduleDetection: "force",
    types: ["node"],
    typeRoots: [resolve("node_modules/@types")],
  }
  // Configure and run the compiler from the real directory so it reports short relative paths.
  const root = await realpath(project)
  const check = async (name: string, files: Set<string>, jsx: object) => {
    const config = join(root, name)
    await writeFile(
      config,
      JSON.stringify({
        compilerOptions: { ...compilerOptions, ...jsx },
        files: [...files].map((file) => relative(project, file)),
      }),
    )
    try {
      await run(
        process.execPath,
        [resolve("node_modules/typescript-native/bin/tsc"), "-p", config, "--pretty", "false"],
        { cwd: root, maxBuffer: 16 * 1024 * 1024 },
      )
      return ""
    } catch (error) {
      const { stdout, stderr } = error as { stdout?: string; stderr?: string }
      return (stdout ?? "") + (stderr ?? "") || String(error)
    }
  }
  const diagnostics = (
    await Promise.all([
      check("tsconfig.solid.json", modules, {}),
      check("tsconfig.react.json", reactModules, { jsx: "react-jsx", jsxImportSource: "react" }),
    ])
  ).join("")
  assert.equal(diagnostics, "")
}

async function extractFrameworkSources(
  project: string,
  solidModules: Set<string>,
  reactModules: Set<string>,
) {
  const bundles = new Map<
    string,
    { directory: string; packages: Map<string, string>; entries: Map<string, string> }
  >()
  const site = resolve("apps/web")
  const projectConfig = await loadProject(site, await capture(site))
  const examples = componentRegistry([], [], undefined, projectConfig.examples).get(
    "Example",
  )?.exampleAssets
  assert.ok(examples)
  const callout = examples.get("framework-callout")?.example
  assert.ok(callout?.variants)
  for (const [host, implementation, packages] of [
    ["solid", "solid", ["@docs-sdk-dev/solid"]],
    ["react", "react", ["react", "@docs-sdk-dev/react"]],
    ["next", "react", ["react", "@docs-sdk-dev/react"]],
  ] as const) {
    const variant: ExampleVariant | undefined = callout.variants.find(
      ({ context }) => (context.integration ?? context.framework) === host,
    )
    assert.ok(variant, "missing Callout for " + host)
    assert.deepEqual(variant.files, [
      "content/examples/framework-callout." + implementation + ".tsx",
    ])
    assert.deepEqual(variant.setup?.packages, packages)
  }
  for (const { example } of examples.values()) {
    if (!example.id.startsWith("framework-")) continue
    for (const variant of example.variants ?? []) {
      if (variant.resource) continue
      const files = variant.files ?? []
      const detail = `${variant.id} (${variant.context?.framework})`
      assert.ok(files.includes(variant.source), `${detail}: missing entry source`)
      const bundleKey = JSON.stringify([variant.framework, [...files].sort()])
      let bundle = bundles.get(bundleKey)
      if (!bundle) {
        bundle = {
          directory: join(project, "preview-" + bundles.size),
          packages: new Map(),
          entries: new Map(),
        }
        bundles.set(bundleKey, bundle)
        for (const file of files) {
          const source = await readFile(resolve("apps/web", file), "utf8")
          if (/\.tsx?$/.test(file)) {
            for (const { fileName } of ts.preProcessFile(source, true, true).importedFiles) {
              if (fileName.startsWith(".")) {
                const dependency = join(dirname(file), fileName)
                assert.ok(
                  [dependency, dependency + ".ts", dependency + ".tsx"].some((path) =>
                    files.includes(path),
                  ),
                  `${detail}: ${file} imports undisclosed local source ${fileName}`,
                )
              } else {
                const packageName = fileName
                  .split("/")
                  .slice(0, fileName[0] === "@" ? 2 : 1)
                  .join("/")
                bundle.packages.set(packageName, file)
              }
            }
          }
          const target = join(bundle.directory, file)
          await mkdir(dirname(target), { recursive: true })
          await writeFile(target, source)
        }
      }
      for (const [name, file] of bundle.packages)
        assert.ok(
          variant.setup?.packages.includes(name),
          `${detail}: ${file} imports undisclosed setup package ${name}`,
        )

      const declaration = `export { ${variant.export} } from "./${variant.source.replace(/\.tsx?$/, "")}"\n`
      let entry = bundle.entries.get(declaration)
      if (!entry) {
        entry = join(bundle.directory, `entry-${bundle.entries.size}.ts`)
        bundle.entries.set(declaration, entry)
        await writeFile(entry, declaration)
      }
      const target = variant.framework === "react" ? reactModules : solidModules
      target.add(entry)
    }
  }
}
