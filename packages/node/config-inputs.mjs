import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { isAbsolute, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"

const projects = new Map()

export function setModuleInputs(namespace, inputs) {
  projects.set(namespace, inputs)
}

export function forgetModuleInputs(namespace) {
  projects.delete(namespace)
}

export function initialize(port) {
  port.on("message", ({ namespace, inputs, ready }) => {
    if (ready) {
      setModuleInputs(namespace, inputs)
      ready.postMessage(true)
      ready.close()
    } else forgetModuleInputs(namespace)
  })
}

export function load(url, context, next) {
  return readModuleInput(url, context) ?? next(url, context)
}

export function readModuleInput(url, { format, importAttributes }, synchronous = false) {
  if (!url.startsWith("file:")) return
  const address = new URL(url)
  const commonjs = format === "commonjs" && address.pathname.endsWith(".cjs")
  const typescriptCommonjs = (format === "commonjs" || format === "commonjs-typescript") && address.pathname.endsWith(".cts")
  const attributes = Object.keys(importAttributes ?? {})
  if (format === "json" ? importAttributes?.type !== "json" || attributes.length !== 1
    : (!commonjs && !typescriptCommonjs && format !== "module" && format !== "module-typescript") || attributes.length) return
  const project = projects.get(address.searchParams.get("tsx-namespace"))
  if (!project) return
  const path = relative(project.root, fileURLToPath(address)).split(sep).join("/")
  if (path.startsWith("../") || isAbsolute(path) || path.split("/").some(part => project.ignored.has(part))) return
  const revision = project.files.get(path)
  if (!revision && project.scoped) {
    throw Object.assign(new Error("Declare this project module in docs.inputs.json."),
      { code: "DOCS_SNAPSHOT_INPUT", docsModuleSource: path })
  }
  // Supply the checked bytes to tsx rather than hashing a downstream loader's transformation.
  let source
  try { source = readFileSync(address) } catch (error) {
    if (!["ENOENT", "ENOTDIR", "EISDIR"].includes(error.code)) throw error
  }
  if (!source || createHash("sha256").update(source).digest("hex") !== revision) {
    throw Object.assign(new Error("A project module changed after the snapshot was captured."),
      { code: "DOCS_PLAN_STALE", docsModuleSource: path })
  }
  // Let tsx translate .cts and keep the native CommonJS require APIs on the asynchronous path.
  if (typescriptCommonjs || (commonjs && !synchronous)) return
  return { format, source, shortCircuit: true }
}
