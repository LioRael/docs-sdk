import type { OgImagesManifest } from "./og-images.js"

/** Serve the on-demand images explicitly named by one immutable public Web publication. */
export function createOgResourceHandler(manifest: OgImagesManifest, root = process.cwd()) {
  const entries = new Map(
    manifest.entries.filter((entry) => entry.supportsRuntime).map((entry) => [entry.path, entry]),
  )
  let renderer: Promise<ReturnType<(typeof import("./og-images.js"))["createOgImages"]>> | undefined
  return async (path: string, request?: Request): Promise<Response | undefined> => {
    const entry = entries.get(path)
    if (!entry) return
    const etag = `"${entry.path.split("/").at(-1)!.slice(0, -4)}"`
    const headers = {
      etag,
      "cache-control": "public, max-age=31536000, immutable",
      "content-type": "image/png",
      "x-content-type-options": "nosniff",
    }
    const matches = request?.headers
      .get("if-none-match")
      ?.split(",")
      .some((tag) => [etag, "*"].includes(tag.trim().replace(/^W\//, "")))
    renderer ??= import("./og-images.js").then(({ createOgImages, createOgFileCache }) =>
      createOgImages({
        root,
        manifest,
        cache: createOgFileCache(root),
        onDiagnostic(finding) {
          console.warn(`${finding.code}: ${finding.path}: ${finding.message}`)
        },
      }),
    )
    const result = await (await renderer).render(path, request?.signal)
    if (!result) return
    if ("bytes" in result) {
      const observed = { ...headers, "x-docs-og-cache": result.cache }
      if (matches) return new Response(null, { status: 304, headers: observed })
      return new Response(request?.method === "HEAD" ? null : Buffer.from(result.bytes), {
        headers: observed,
      })
    }
    return new Response(
      null,
      result.fallback
        ? {
            status: 307,
            headers: { "cache-control": "no-store", location: result.fallback.url },
          }
        : { status: 404, headers: { "cache-control": "no-store" } },
    )
  }
}
