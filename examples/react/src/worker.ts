import { openPinnedReader } from "@docs-sdk-dev/core/document-reader"
import { createPortalHandler } from "./delivery.js"

interface Environment {
  INVENTORY_SHA256: string
  PUBLICATION_PREFIX?: string
  PUBLICATION: { get(path: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null> }
  ASSETS: { fetch(request: Request): Promise<Response> }
}

type Publication = Awaited<ReturnType<typeof openPinnedReader>>
const readers = new WeakMap<
  Environment["PUBLICATION"],
  { revision: string; prefix: string; publication: Publication }
>()

async function openPublication(
  bucket: Environment["PUBLICATION"],
  revision: string,
  prefix: string,
) {
  const cached = readers.get(bucket)
  if (cached?.revision === revision && cached.prefix === prefix) return cached.publication
  const publication = await openPinnedReader(revision, {
    async readBytes(path) {
      const object = await bucket.get(prefix ? prefix + "/" + path : path)
      if (!object) throw new Error("Missing published artifact " + path)
      return new Uint8Array(await object.arrayBuffer())
    },
    async sha256(bytes) {
      const hash = await crypto.subtle.digest("SHA-256", Uint8Array.from(bytes))
      return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("")
    },
  })
  // Share verified metadata only. Each request opens and consumes its own R2 object body.
  readers.set(bucket, { revision, prefix, publication })
  return publication
}

export default {
  async fetch(request: Request, env: Environment) {
    const prefix = (env.PUBLICATION_PREFIX ?? "").replace(/\/+$/, "")
    const publication = await openPublication(env.PUBLICATION, env.INVENTORY_SHA256, prefix)
    return createPortalHandler(publication, {
      renderOnRequest: (scope) => scope === "help",
      serveAsset: (request) => env.ASSETS.fetch(request),
    })(request)
  },
}
