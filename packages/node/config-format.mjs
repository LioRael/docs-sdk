// tsx otherwise treats a .ts config as CommonJS when its directory has no ESM package manifest.
/** @param {string | undefined} parent */
function configImport(parent) {
  return (
    parent &&
    (parent.endsWith("?docs-config-entry") || parent.includes("tsx-namespace=docs-config-"))
  )
}

/** @param {string | undefined} parent
 * @param {ReturnType<import("node:module").ResolveHookSync>} result
 * @returns {ReturnType<import("node:module").ResolveHookSync>}
 */
export function configFormat(parent, result) {
  if (!configImport(parent) || !result.url.startsWith("file:")) return result
  const url = new URL(result.url)
  // The asynchronous tsx loader can encode its namespace in a CommonJS filename.
  if (url.searchParams.has("tsx-commonjs-virtual-query")) {
    const suffix = url.pathname.lastIndexOf("%3F")
    if (suffix !== -1) url.pathname = url.pathname.slice(0, suffix)
    url.searchParams.delete("tsx-commonjs-virtual-query")
    url.searchParams.delete("tsx-commonjs-export-preparse")
  }
  if (url.pathname.includes("/node_modules/") || !/\.tsx?$/.test(url.pathname)) return result
  return { ...result, url: url.href, format: "module" }
}

/** @type {import("node:module").ResolveHook} */
export const resolve = async (specifier, context, next) =>
  configFormat(context.parentURL, await next(specifier, context))
