// tsx otherwise treats a .ts config as CommonJS when its directory has no ESM package manifest.
function configFormat(parent, url) {
  return parent && (parent.endsWith("?docs-config-entry") || parent.includes("tsx-namespace=docs-config-"))
    && url.startsWith("file:") && !url.includes("/node_modules/") && /\.tsx?(?:\?|$)/.test(url)
}

// The format must be set before tsx decides whether to transform the source as ESM.
export const resolve = async (specifier, context, next) => {
  const result = await next(specifier, context)
  return configFormat(context.parentURL, result.url) ? { ...result, format: "module" } : result
}
