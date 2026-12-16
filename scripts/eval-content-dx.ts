import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { decodeArtifactInventory, type Manifest } from "@docs-sdk-dev/reader"
import {
  createSourceFile,
  isImportDeclaration,
  isNamedImports,
  isStringLiteral,
  ScriptTarget,
} from "typescript"

const guide = "content/guide/deploy.md"
const activation = "content/extensions/notes.extension.ts"
const localView = "content/pages/guide/release-guide.ts"
const dependent = "content/extensions/release-guide.extension.ts"
const extensionRoute = "/guide/release-notes/"
const output = "dist/site"
const title = "Release notes"

function command(file: string, args: string[], cwd: string) {
  return execFileSync(file, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
}

async function authoredFiles(root: string, folder = ""): Promise<[string, string][]> {
  const entries = await readdir(join(root, folder), { withFileTypes: true })
  return (
    await Promise.all(
      entries.map(async (entry): Promise<[string, string][]> => {
        if (entry.name.startsWith(".") || ["dist", "node_modules"].includes(entry.name)) return []
        const path = folder ? folder + "/" + entry.name : entry.name
        if (entry.isDirectory()) return authoredFiles(root, path)
        return entry.isFile() ? [[path, await readFile(join(root, path), "utf8")]] : []
      }),
    )
  ).flat()
}

async function measure(
  root: string,
  task: string,
  budget: { edits: string[]; steps: number; importedSymbols?: number },
  use: (
    step: (description: string, action: () => unknown | Promise<unknown>) => Promise<void>,
  ) => Promise<void>,
) {
  const before = new Map(await authoredFiles(root))
  const steps: string[] = []
  await use(async (description, action) => {
    steps.push(description)
    await action()
  })
  const after = new Map(await authoredFiles(root))
  const files = [...new Set([...before.keys(), ...after.keys()])]
    .filter((path) => before.get(path) !== after.get(path))
    .sort()
  const globalConfiguration = files.filter((path) =>
    /^(docs\.config\.|content\/project\.)/.test(path),
  )
  const dependencyFiles: string[] = files.filter(
    (path) => path === "package.json" || path === "package-lock.json",
  )
  const edits = files.filter((path) => !dependencyFiles.includes(path))
  const importedSymbols = new Set<string>()
  for (const path of edits.filter((path) => path.endsWith(".ts"))) {
    const text = after.get(path)
    if (text === undefined) continue
    for (const node of createSourceFile(path, text, ScriptTarget.Latest).statements) {
      if (
        !isImportDeclaration(node) ||
        !isStringLiteral(node.moduleSpecifier) ||
        !node.importClause ||
        node.importClause.isTypeOnly
      )
        continue
      const module = node.moduleSpecifier.text
      const { name, namedBindings } = node.importClause
      if (name) importedSymbols.add(module + "#default")
      if (!namedBindings) continue
      if (!isNamedImports(namedBindings)) importedSymbols.add(module + "#*")
      else
        for (const name of namedBindings.elements) {
          if (!name.isTypeOnly)
            importedSymbols.add(module + "#" + (name.propertyName ?? name.name).text)
        }
    }
  }
  assert.deepEqual(globalConfiguration, [], task)
  assert.deepEqual(edits, budget.edits, task)
  assert.equal(steps.length, budget.steps, task)
  assert.equal(importedSymbols.size, budget.importedSymbols ?? 0, task)
  return {
    task,
    steps,
    edits,
    dependencyFiles,
    globalConfiguration,
    importedSymbols: [...importedSymbols].sort(),
  }
}

export async function evalContentDx() {
  const scratch = resolve(".docs-sdk")
  await mkdir(scratch, { recursive: true })
  const workspace = await mkdtemp(join(scratch, "content-dx-"))
  const root = join(workspace, "project")
  const cli = resolve("packages/cli/dist/cli.js")
  const build = () => {
    command(process.execPath, [cli, "build"], root)
  }
  const file = (path: string) => readFile(join(root, path), "utf8")
  const manifest = async () => JSON.parse(await file(join(output, "manifest.json"))) as Manifest
  const scripts = async () => {
    const bytes = await readFile(join(root, output, "artifacts.json"))
    return Object.fromEntries(
      Object.entries(decodeArtifactInventory(bytes).files).filter(
        ([name]) => name.startsWith("assets/") && /\.(?:js|mjs)$/.test(name),
      ),
    )
  }
  async function write(path: string, text: string) {
    const target = join(root, path)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, text)
  }

  try {
    await write("package.json", '{"name":"content-dx-consumer","private":true,"type":"module"}\n')
    const publish = await measure(
      root,
      "Publish a Markdown page",
      { edits: [guide], steps: 2 },
      async (step) => {
        await step("Write the Markdown page at its URL", () =>
          write(guide, "# Deploy\n\nCopy the built site to your host.\n"),
        )
        await step("Run docs build", build)
      },
    )
    const deployment = (await manifest()).documents.find(({ route }) => route === "/guide/deploy/")
    assert.ok(deployment)
    assert.match(await file(join(output, deployment.markdown)), /Copy the built site to your host/)
    const defaultScripts = await scripts()
    assert.ok(Object.keys(defaultScripts).length > 0, "expected the default Site browser assets")

    const addon = resolve("tests/fixtures/content-dx-package")
    const tarball = command(
      "npm",
      ["pack", "--silent", "--pack-destination", workspace],
      addon,
    ).trim()
    const enable = await measure(
      root,
      "Enable a packaged extension",
      { edits: [activation], steps: 3, importedSymbols: 1 },
      async (step) => {
        await step("Install the extension package", () => {
          command(
            "npm",
            ["install", "--offline", "--ignore-scripts", "--no-audit", join(workspace, tarball)],
            root,
          )
        })
        await step("Write the activation file", () =>
          write(
            activation,
            `import { notes } from "@docs-dx/notes"\n\nexport default notes({ title: "${title}" })\n`,
          ),
        )
        await step("Run docs build", build)
      },
    )
    const enabled = await manifest()
    const notesPage = enabled.documents.find(({ route }) => route === extensionRoute)
    assert.equal(notesPage?.title, title)
    assert.ok(enabled.extensions?.some(({ id }) => id === "notes"))
    assert.match(await file(join(output, notesPage!.markdown)), /published release summary/)
    assert.deepEqual(await scripts(), defaultScripts, "static extension changed browser scripts")

    const compose = await measure(
      root,
      "Include a packaged document in a local page",
      { edits: [localView], steps: 2, importedSymbols: 2 },
      async (step) => {
        await step("Write a page that includes the package's document ID", () =>
          write(
            localView,
            `import { doc, include } from "@docs-sdk-dev/core/authoring"

export const meta = { title: "Deployment release guide" }
export default [
  include(doc("views/release-notes")),
  { markdown: "Confirm the release in your deployment log." },
]
`,
          ),
        )
        await step("Run docs build", build)
      },
    )
    command(
      process.execPath,
      [
        resolve("node_modules/typescript/bin/tsc"),
        "--ignoreConfig",
        "--noEmit",
        "--strict",
        "--skipLibCheck",
        "--module",
        "NodeNext",
        "--target",
        "ES2023",
        localView,
      ],
      root,
    )
    const composed = await manifest()
    const guidePage = composed.documents.find(({ route }) => route === "/guide/release-guide/")
    assert.ok(guidePage)
    const guideText = await file(join(output, guidePage.markdown))
    assert.match(
      guideText,
      /published release summary[\s\S]+Confirm the release in your deployment log/,
    )
    assert.deepEqual(await scripts(), defaultScripts, "static composition changed browser scripts")

    const requirement = (
      version: string,
    ) => `import { defineExtension } from "@docs-sdk-dev/core/extensions"

export default defineExtension({
  id: "release-guide",
  version: "1.0.0",
  requires: { notes: "${version}" },
})
`
    await write(dependent, requirement("^2"))
    const failure = spawnSync(process.execPath, [cli, "build", "--json"], {
      cwd: root,
      encoding: "utf8",
    })
    assert.ifError(failure.error)
    assert.equal(failure.status, 1, failure.stdout + failure.stderr)
    const { diagnostics } = JSON.parse(failure.stderr.trim().split("\n").at(-1)!) as {
      diagnostics: { code: string; source: string; message: string }[]
    }
    assert.equal(diagnostics[0]?.code, "DOCS_EXTENSION_CONFLICT")
    assert.equal(diagnostics[0]?.source, dependent)
    assert.match(diagnostics[0]?.message, /requires notes at \^2.*Enabled version is 1\.0\.0/)
    assert.equal((await manifest()).buildRevision, composed.buildRevision)

    const recover = await measure(
      root,
      "Recover from an incompatible extension dependency",
      { edits: [dependent], steps: 2, importedSymbols: 1 },
      async (step) => {
        await step("Correct the version range in the reported activation file", () =>
          write(dependent, requirement("^1")),
        )
        await step("Run docs build", build)
      },
    )
    assert.ok((await manifest()).extensions?.some(({ id }) => id === "release-guide"))
    assert.deepEqual(await scripts(), defaultScripts)

    // Disable the package after removing the local view and its dependency requirement.
    await rm(join(root, localView))
    await rm(join(root, dependent))
    const disable = await measure(
      root,
      "Disable an unused extension",
      { edits: [activation], steps: 2 },
      async (step) => {
        await step("Delete the activation file", () => rm(join(root, activation)))
        await step("Run docs build", build)
      },
    )
    assert.deepEqual(disable.dependencyFiles, [])
    const disabled = await manifest()
    assert.ok(!disabled.documents.some(({ route }) => route === extensionRoute))
    assert.ok(!disabled.extensions?.some(({ id }) => id === "notes"))
    assert.ok(disabled.documents.some(({ route }) => route === deployment.route))
    await file("node_modules/@docs-dx/notes/package.json")
    assert.deepEqual(await scripts(), defaultScripts)

    const run = (...args: string[]) => command(process.execPath, [cli, ...args], root)
    const created = "content/guide/starting.md"
    const create = await measure(
      root,
      "Create a page with a reviewed CLI write",
      {
        edits: [created],
        steps: 2,
      },
      async (step) => {
        let review = ""
        await step("Preview the inferred file and route", () => {
          const preview = JSON.parse(run("new", "guide/starting")) as {
            file: string
            route: string
            review: string
          }
          assert.equal(preview.file, created)
          assert.equal(preview.route, "/guide/starting/")
          review = preview.review
        })
        await step("Apply the exact reviewed change", () =>
          run("new", "guide/starting", "--apply", review),
        )
      },
    )
    const moved = "content/guide/getting-ready.md"
    const move = await measure(
      root,
      "Move a page and retain its semantic identity",
      {
        edits: [moved, created].sort(),
        steps: 3,
      },
      async (step) => {
        let review = ""
        await step("Preview a move and review affected routes", () => {
          const preview = JSON.parse(run("move", "guide/starting", "guide/getting-ready")) as {
            findings: unknown[]
            redirects: unknown[]
            review: string
          }
          assert.equal(preview.findings.length, 0)
          assert.deepEqual(preview.redirects, [])
          review = preview.review
        })
        await step("Apply the reviewed source transaction", () =>
          run("move", "guide/starting", "guide/getting-ready", "--apply", review),
        )
        await step("Explain the new route", () => {
          const explanation = JSON.parse(run("explain", "/guide/getting-ready/")) as {
            source: string
            identity: { id: string }
            navigation: { directory: string }
          }
          assert.equal(explanation.source, moved)
          assert.equal(explanation.identity.id, "starting")
          assert.equal(explanation.navigation.directory, "included")
        })
      },
    )
    assert.match(run("typegen", "--project"), /guide\/starting/)

    const view = "content/navigation/handbook.navigation.ts"
    const discoverNavigation = await measure(
      root,
      "Compose a named view from a directory",
      { edits: [view], steps: 2, importedSymbols: 2 },
      async (step) => {
        await step("Write the directory composition", () =>
          write(
            view,
            `import { defineNavigation, nav } from "@docs-sdk-dev/core"
export default defineNavigation([nav.directory("guide")])`,
          ),
        )
        await step("Run docs build", build)
      },
    )
    const page = "content/guide/automatic.md"
    const automaticPlacement = await measure(
      root,
      "Add a page to the directory and composed navigation",
      { edits: [page], steps: 2 },
      async (step) => {
        await step("Write a Markdown page", () => write(page, "# Automatically placed\n"))
        await step("Run docs build", build)
      },
    )
    const published = await manifest()
    const automatic = published.documents.find(({ route }) => route === "/guide/automatic/")
    assert.ok(automatic)
    assert.ok(
      published.navigationViews
        ?.find(({ name }) => name === "handbook")
        ?.nodes[0]?.children?.some(({ document }) => document === automatic.key),
    )
    const localNavigation = "content/guide/navigation.json"
    const scopeNavigation = await measure(
      root,
      "Set a directory sidebar without project configuration",
      { edits: [localNavigation], steps: 2 },
      async (step) => {
        await step("Write a directory navigation file", () =>
          write(
            localNavigation,
            JSON.stringify([{ kind: "directory", path: "guide", title: "Handbook contents" }]),
          ),
        )
        await step("Run docs build", build)
      },
    )
    const scopedPage = (await manifest()).documents.find(
      ({ route }) => route === "/guide/automatic/",
    )
    assert.equal(scopedPage?.presentation?.sidebar, "guide/navigation")
    assert.match(await file(join(output, "guide/automatic/index.html")), /Handbook contents/)

    const archive = "content/guide/backup.txt"
    const localDownload = await measure(
      root,
      "Publish a file beside its documentation",
      { edits: [archive, guide], steps: 3 },
      async (step) => {
        await step("Write the reusable file beside the document", () =>
          write(archive, "Backup checklist.\n"),
        )
        await step("Link to the file relative to its document", async () =>
          write(guide, (await file(guide)) + "\n[Backup checklist](./backup.txt)\n"),
        )
        await step("Run docs build", build)
      },
    )
    const result = await file(join(output, "guide/deploy/index.html"))
    const download = /href="\/(resource-assets\/authored\/[a-f0-9]{64}\.txt)"/.exec(result)?.[1]
    assert.ok(download)
    assert.equal(await file(join(output, download)), "Backup checklist.\n")

    const labels = "site/labels/en.json"
    const overrideLabel = await measure(
      root,
      "Override one theme label",
      { edits: [labels], steps: 2 },
      async (step) => {
        await step("Write the single label", () =>
          write(labels, JSON.stringify({ search: "Search the handbook" })),
        )
        await step("Run docs build", build)
      },
    )
    assert.match(await file(join(output, "guide/automatic/index.html")), /Search the handbook/)
    assert.deepEqual(await scripts(), defaultScripts, "labels or navigation changed client JS")

    return {
      pass: true,
      measurement: "scripted",
      tasks: [
        publish,
        enable,
        compose,
        recover,
        disable,
        create,
        move,
        discoverNavigation,
        automaticPlacement,
        scopeNavigation,
        localDownload,
        overrideLabel,
      ],
      staticRuntime: {
        scripts: Object.keys(defaultScripts).length,
        bytes: Object.values(defaultScripts).reduce((total, script) => total + script.bytes, 0),
        additionalBytes: 0,
      },
    }
  } finally {
    await rm(workspace, { recursive: true, force: true })
  }
}
