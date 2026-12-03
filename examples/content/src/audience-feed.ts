import { createPublishedView, type PublicationStore } from "@docs-sdk-dev/core/edit"

/** A private JSON feed. The host authenticates each request and supplies the document IDs the caller may read. */
export function createAudienceFeed(
  store: Pick<PublicationStore, "release" | "readPublished" | "readPublishedBatch">,
  authorize: (request: Request) => Promise<readonly string[] | null>,
) {
  return async (request: Request) => {
    const privateHeaders = { "Cache-Control": "private, no-store" }
    if (new URL(request.url).pathname !== "/feed")
      return new Response(null, { status: 404, headers: privateHeaders })
    if (request.method !== "GET" && request.method !== "HEAD")
      return new Response(null, { status: 405, headers: { ...privateHeaders, Allow: "GET, HEAD" } })
    const allowed = await authorize(request)
    if (!allowed) return new Response(null, { status: 403, headers: privateHeaders })
    const release = await store.release()
    if (!release) return new Response(null, { status: 404, headers: privateHeaders })
    const view = createPublishedView(store, release, allowed)
    const visible = view.revision((text) => text)
    const hash = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode("docs-feed-v1\n" + visible),
    )
    const tag =
      '"' +
      Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("") +
      '"'
    const headers = {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, no-cache",
      ETag: "W/" + tag,
      Vary: "Authorization, Cookie",
    }
    const matches = request.headers
      .get("If-None-Match")
      ?.split(",")
      .some((value) => value.trim() === "*" || value.trim().replace(/^W\//, "") === tag)
    if (matches) return new Response(null, { status: 304, headers })
    return new Response(
      request.method === "HEAD" ? null : JSON.stringify(await view.exportDocuments()),
      { headers },
    )
  }
}
