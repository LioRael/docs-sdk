import { createHash } from "node:crypto"
import { isAbsolute, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"

const projects = new Map()

export function initialize(port) {
  port.on("message", ({ namespace, root, files, ready }) => {
    if (ready) {
      projects.set(namespace, { root, files })
      ready.postMessage(true)
      ready.close()
    } else projects.delete(namespace)
  })
}

export async function load(url, context, next) {
  const result = await next(url, context)
  // CommonJS may read its source through a separate loader.
  if (!url.startsWith("file:") || result.source == null || result.format?.startsWith("commonjs")) return result
  const address = new URL(url)
  const project = projects.get(address.searchParams.get("tsx-namespace"))
  if (!project) return result
  const path = relative(project.root, fileURLToPath(address)).split(sep).join("/")
  const revision = !isAbsolute(path) && project.files.get(path)
  if (!revision) return result
  const source = typeof result.source === "string" || ArrayBuffer.isView(result.source)
    ? result.source : new Uint8Array(result.source)
  if (createHash("sha256").update(source).digest("hex") !== revision) {
    throw Object.assign(new Error("A project module changed after the snapshot was captured."),
      { code: "DOCS_PLAN_STALE", docsModuleSource: path })
  }
  return result
}
