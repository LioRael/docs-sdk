import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, resolve } from "node:path"

const require = createRequire(import.meta.url)
const entry = require.resolve("@docs-sdk-dev/core")
const manifest: unknown = JSON.parse(
  readFileSync(resolve(dirname(entry), "../package.json"), "utf8"),
)
if (
  !manifest ||
  typeof manifest !== "object" ||
  !("version" in manifest) ||
  typeof manifest.version !== "string"
)
  throw new Error("Missing the Docs SDK source version.")

export default { docsSourceVersion: manifest.version }
