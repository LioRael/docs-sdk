import { openPinnedReader } from "@docs-sdk-dev/core/document-reader"
import { createPortalHandler } from "./delivery.js"

interface Environment {
  INVENTORY_SHA256: string
  PUBLICATION: { get(path: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null> }
  ASSETS: { fetch(request: Request): Promise<Response> }
}

export default {
  async fetch(request: Request, env: Environment) {
    const publication = await openPinnedReader(env.INVENTORY_SHA256, {
      async readBytes(path) {
        const object = await env.PUBLICATION.get(path)
        if (!object) throw new Error("Missing published artifact " + path)
        return new Uint8Array(await object.arrayBuffer())
      },
      async sha256(bytes) {
        const hash = await crypto.subtle.digest("SHA-256", Uint8Array.from(bytes))
        return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("")
      },
    })
    return createPortalHandler(publication, { renderOnRequest: scope => scope === "help",
      serveAsset: request => env.ASSETS.fetch(request) })(request)
  },
}
