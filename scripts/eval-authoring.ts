import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { basename, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { createReader, type Manifest } from "@docs-sdk-dev/core/reader"
import { capture, digest, loadProject } from "../packages/cli/src/project.ts"
import { check } from "../packages/cli/src/check.ts"
import { buildSite } from "../packages/cli/src/operations.ts"
import { buildSemanticIndex, readPage } from "@docs-sdk-dev/core"

const file = "content/pages/tasks/sign-in.md"
const entity = "api:sessions/signIn"
const directory = resolve(".docs-sdk/authoring-evals")
const instructions = "The sign-in endpoint moved. Use the contract report and the current API source to update the client instructions and their entity pin. Edit only content/pages/tasks/sign-in.md. Keep the existing title, status code and account-token guidance."

async function immutableInputs(root: string) {
  const snapshot = await capture(root)
  return Object.fromEntries([...snapshot.files].filter(([name]) => name !== file).map(([name, input]) => [name, input.revision]))
}

export async function prepareAuthoringEval() {
  await mkdir(directory, { recursive: true })
  const root = await mkdtemp(resolve(directory, "sign-in-"))
  for (const name of ["content", "src"]) await cp(resolve("examples/content", name), resolve(root, name), { recursive: true })
  await writeFile(resolve(root, "package.json"), '{"type":"module"}')
  const snapshot = await capture(root)
  const definition = await loadProject(root, snapshot)
  const fact = buildSemanticIndex([], { digest, entities: definition.entities }).index.entities.find(item => item.id === entity)!.variants[0]!
  await mkdir(resolve(root, "content/pages/tasks"), { recursive: true })
  await writeFile(resolve(root, file), [
    "---", "references:", "  - object: " + entity, "    revision: " + fact.revision, "---", "",
    "# Client sign-in", "", "Send your account token to `POST /session`. A successful request returns 204.", "",
  ].join("\n"))
  await buildSite(root)
  const spec = resolve(root, "content/sources/sessions.openapi.json")
  const data = JSON.parse(await readFile(spec, "utf8"))
  data.paths["/v2/sessions"] = data.paths["/session"]
  delete data.paths["/session"]
  await writeFile(spec, JSON.stringify(data, null, 2) + "\n")
  await writeFile(root + ".json", JSON.stringify(await immutableInputs(root)))
  return { run: basename(root), root, instructions }
}

export async function gradeAuthoringEval(run: string) {
  if (!/^sign-in-[a-zA-Z0-9]+$/.test(run)) throw new Error("Expected an authoring evaluation run ID.")
  const root = resolve(directory, run)
  const expected = JSON.parse(await readFile(root + ".json", "utf8")) as Record<string, string>
  const current = await immutableInputs(root)
  const changed = [...new Set([...Object.keys(current), ...Object.keys(expected)])].filter(name => current[name] !== expected[name])
  if (changed.length) return { pass: false, failures: ["Changed inputs outside the assigned page: " + changed.join(", ")] }
  // Grade a copy so an unsuccessful attempt preserves the agent's published baseline for impact queries.
  const scratch = await mkdtemp(resolve(directory, "grade-"))
  try {
    for (const name of ["content", "src", "package.json"]) await cp(resolve(root, name), resolve(scratch, name), { recursive: true })
    return await gradeProject(scratch)
  } finally { await rm(scratch, { recursive: true, force: true }) }
}

async function gradeProject(root: string) {
  const issues: string[] = []
  const report = await check(root)
  if (report.findings.some(item => item.entity === "document:tasks/sign-in" && item.contract === "reference-current"))
    issues.push("The page has a stale semantic reference.")
  await buildSite(root)
  const output = resolve(root, "dist/site")
  const manifest: Manifest = JSON.parse(await readFile(resolve(output, "manifest.json"), "utf8"))
  const reader = createReader(manifest, path => readFile(resolve(output, path), "utf8"))
  const record = manifest.documents.find(doc => doc.identity.scope === "tasks" && doc.identity.id === "sign-in")
  const page = record && await reader.read(record.identity)
  if (!page || record?.title !== "Client sign-in" || !/POST \/v2\/sessions\b/.test(page.markdown)
    || /POST \/session\b/.test(page.markdown) || !/account token/i.test(page.markdown) || !/\b204\b/.test(page.markdown))
    issues.push("Published client instructions must explain the current endpoint, token and success response.")
  const document = readPage("tasks/sign-in.md", await readFile(resolve(root, file), "utf8"), file)
  if (!document.references?.some(ref => ref.object === entity && ref.revision)) issues.push("The page must retain its API pin.")
  return { pass: !issues.length, failures: issues }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [action, run] = process.argv.slice(2)
  if (action !== "prepare" && (action !== "grade" || !run)) throw new Error("Use prepare or grade <run>.")
  const result = action === "prepare" ? await prepareAuthoringEval() : await gradeAuthoringEval(run!)
  console.log(JSON.stringify(result, null, 2))
  if ("pass" in result && !result.pass) process.exitCode = 1
}
