import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, resolve } from "node:path"

const require = createRequire(import.meta.url)

function requirements(name: string) {
  const entry = require.resolve(`@docs-sdk-dev/${name === "react" ? "react/theme" : name}`)
  const manifest = JSON.parse(readFileSync(resolve(dirname(entry), "../package.json"), "utf8")) as {
    version: string
    engines: { node: string }
    peerDependencies: Record<string, string>
    peerDependenciesMeta?: Record<string, { optional?: boolean }>
  }
  const peers = Object.entries(manifest.peerDependencies)
    .filter(([peer]) => !manifest.peerDependenciesMeta?.[peer]?.optional)
    .map(([peer, range]) => `${peer}@${range}`)
  return {
    version: manifest.version,
    node: manifest.engines.node,
    peers: peers.join(", "),
    web: manifest.peerDependencies["@solidjs/web"] ?? "",
  }
}

const cli = requirements("cli")
export default {
  docsSourceVersion: cli.version,
  cliNode: cli.node,
  siteRuntime: requirements("site"),
  solidRuntime: requirements("solid"),
  reactRuntime: requirements("react"),
  nextRuntime: requirements("next"),
  astroRuntime: requirements("astro"),
  viteRuntime: requirements("vite"),
}
