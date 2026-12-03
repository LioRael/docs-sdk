import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import type { Manifest } from "@docs-sdk-dev/reader"

const guide = "content/pages/guide/deploy.md"
const activation = "content/extensions/notes.extension.ts"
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
  budget: { edits: string[]; steps: number },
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
  assert.deepEqual(globalConfiguration, [], task)
  assert.deepEqual(edits, budget.edits, task)
  assert.equal(steps.length, budget.steps, task)
  return { task, steps, edits, dependencyFiles, globalConfiguration }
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
  const manifest = async (): Promise<Manifest> =>
    JSON.parse(await file(join(output, "manifest.json")))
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

    const addon = resolve("tests/fixtures/content-dx-package")
    const [tarball] = JSON.parse(
      command("npm", ["pack", "--json", "--pack-destination", workspace], addon),
    )
    const enable = await measure(
      root,
      "Enable a packaged extension",
      { edits: [activation], steps: 3 },
      async (step) => {
        await step("Install the extension package", () => {
          command(
            "npm",
            [
              "install",
              "--offline",
              "--ignore-scripts",
              "--no-audit",
              join(workspace, tarball.filename),
            ],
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

    const disable = await measure(
      root,
      "Disable an extension",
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

    return { pass: true, measurement: "scripted", tasks: [publish, enable, disable] }
  } finally {
    await rm(workspace, { recursive: true, force: true })
  }
}
