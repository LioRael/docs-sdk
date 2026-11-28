import { renderToStream } from "@solidjs/web"
import type { Identity } from "@docs-sdk-dev/core"
import type { Manifest } from "@docs-sdk-dev/core/reader"
import { ProductHelp } from "./help.tsx"

export async function renderHelp(manifest: Manifest, readText: (path: string) => Promise<string>, identity: Identity) {
  return await renderToStream(() => <main><ProductHelp manifest={manifest} readText={readText} identity={identity} /></main>)
}
