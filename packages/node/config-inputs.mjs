import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { isAbsolute, relative, resolve as resolvePath, sep } from "node:path"
import { fileURLToPath } from "node:url"

/**
 * @typedef {{
 *   root: string
 *   files: ReadonlyMap<string, string>
 *   scoped: boolean
 *   ignored: ReadonlySet<string>
 *   pageModules?: ReadonlyMap<string, string>
 * }} ModuleInputs
 */

/** @type {Map<string | null, ModuleInputs>} */
const projects = new Map()

/** @param {string} namespace @param {ModuleInputs} inputs */
export function setModuleInputs(namespace, inputs) {
  projects.set(namespace, inputs)
}

/** @param {string} namespace */
export function forgetModuleInputs(namespace) {
  projects.delete(namespace)
}

/**
 * @typedef {{ namespace: string; inputs: ModuleInputs; ready: import("node:worker_threads").MessagePort }
 *   | { namespace: string; inputs?: undefined; ready?: undefined }} InputMessage
 * @param {import("node:worker_threads").MessagePort} port
 */
export function initialize(port) {
  port.on("message", (/** @type {InputMessage} */ { namespace, inputs, ready }) => {
    if (ready) {
      setModuleInputs(namespace, inputs)
      ready.postMessage(true)
      ready.close()
    } else forgetModuleInputs(namespace)
  })
}

/** @param {string} specifier @param {string} [parent] @param {string} [resolved] */
export function checkModuleResolution(specifier, parent, resolved) {
  if (!parent?.startsWith("file:")) return
  const url = new URL(parent)
  const project = projects.get(url.searchParams.get("tsx-namespace"))
  if (!project?.pageModules || !/^(?:\.{1,2}\/|file:|\/)/.test(specifier)) return
  const source = relative(project.root, fileURLToPath(url))
  if (
    source === ".." ||
    source.startsWith(".." + sep) ||
    isAbsolute(source) ||
    source.split(sep).some((part) => project.ignored.has(part))
  )
    return
  const target = resolvePath(fileURLToPath(new URL(resolved ?? specifier, url)))
  const path = relative(project.root, target)
  if (path === ".." || path.startsWith(".." + sep) || isAbsolute(path))
    throw Object.assign(new Error("Page data imports must stay inside the captured project."), {
      code: "DOCS_SNAPSHOT_INPUT",
      docsModuleSource: source.split(sep).join("/"),
    })
}

/** @type {import("node:module").ResolveHook} */
export const resolve = async (specifier, context, next) => {
  checkModuleResolution(specifier, context.parentURL)
  const result = await next(specifier, context)
  if (result.url.startsWith("file:"))
    checkModuleResolution(specifier, context.parentURL, result.url)
  return result
}

/** @type {import("node:module").LoadHook} */
export function load(url, context, next) {
  return readModuleInput(url, context) ?? next(url, context)
}

/**
 * @param {string} url
 * @param {import("node:module").LoadHookContext} context
 * @param {boolean} [synchronous]
 */
export function readModuleInput(url, { format, importAttributes }, synchronous = false) {
  if (!url.startsWith("file:")) return
  const address = new URL(url)
  const project = projects.get(address.searchParams.get("tsx-namespace"))
  if (!project) return
  const path = relative(project.root, fileURLToPath(address)).split(sep).join("/")
  if (
    path === ".." ||
    path.startsWith("../") ||
    isAbsolute(path) ||
    path.split("/").some((part) => project.ignored.has(part))
  ) {
    if (project.pageModules && address.searchParams.has("docs-page-data"))
      throw Object.assign(new Error("Page data imports must stay inside the captured project."), {
        code: "DOCS_SNAPSHOT_INPUT",
        docsModuleSource: path,
      })
    return
  }
  const commonjs = format === "commonjs" && address.pathname.endsWith(".cjs")
  const typescriptCommonjs =
    (format === "commonjs" || format === "commonjs-typescript") && address.pathname.endsWith(".cts")
  const attributes = Object.keys(importAttributes ?? {})
  if (
    format === "json"
      ? importAttributes?.type !== "json" || attributes.length !== 1
      : (!commonjs &&
          !typescriptCommonjs &&
          format !== "module" &&
          format !== "module-typescript") ||
        attributes.length
  )
    return
  const revision = project.files.get(path)
  if (!revision && project.scoped) {
    throw Object.assign(new Error("Declare this project module in docs.inputs.json."), {
      code: "DOCS_SNAPSHOT_INPUT",
      docsModuleSource: path,
    })
  }
  // Supply the checked bytes to tsx rather than hashing a downstream loader's transformation.
  let source
  try {
    source = readFileSync(address)
  } catch (error) {
    const code = /** @type {NodeJS.ErrnoException} */ (error).code
    if (!code || !["ENOENT", "ENOTDIR", "EISDIR"].includes(code)) throw error
  }
  if (!source || createHash("sha256").update(source).digest("hex") !== revision) {
    throw Object.assign(new Error("A project module changed after the snapshot was captured."), {
      code: "DOCS_PLAN_STALE",
      docsModuleSource: path,
    })
  }
  // Let tsx translate .cts and keep the native CommonJS require APIs on the asynchronous path.
  if (typescriptCommonjs || (commonjs && !synchronous)) return
  const replacement = address.searchParams.has("docs-page-data") && project.pageModules?.get(path)
  return {
    format,
    source: typeof replacement === "string" ? replacement : source,
    shortCircuit: true,
  }
}
