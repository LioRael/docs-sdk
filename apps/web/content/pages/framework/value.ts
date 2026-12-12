import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, resolve } from "node:path"

const require = createRequire(import.meta.url)

function peerRange(name: "react" | "solid" | "core") {
  const entry = require.resolve(
    name === "core" ? "@docs-sdk-dev/core/extensions" : `@docs-sdk-dev/${name}/theme`,
  )
  const manifest: unknown = JSON.parse(
    readFileSync(resolve(dirname(entry), "../package.json"), "utf8"),
  )
  if (
    !manifest ||
    typeof manifest !== "object" ||
    !("version" in manifest) ||
    typeof manifest.version !== "string"
  )
    throw new Error(`Missing Docs SDK version for ${name}.`)
  return `^${manifest.version}`
}

export default {
  docsCoreRange: peerRange("core"),
  docsThemePeers: { solid: peerRange("solid"), react: peerRange("react") },
}
