import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, resolve } from "node:path"

const require = createRequire(import.meta.url)

function peerRange(renderer: "react" | "solid") {
  const entry = require.resolve(`@docs-sdk-dev/${renderer}/theme`)
  const manifest: unknown = JSON.parse(
    readFileSync(resolve(dirname(entry), "../package.json"), "utf8"),
  )
  if (
    !manifest ||
    typeof manifest !== "object" ||
    !("version" in manifest) ||
    typeof manifest.version !== "string"
  )
    throw new Error(`Missing Docs SDK version for ${renderer}.`)
  return `^${manifest.version}`
}

export default { docsThemePeers: { solid: peerRange("solid"), react: peerRange("react") } }
