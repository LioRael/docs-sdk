import { defineConfig } from "tsdown"
import astro from "../astro/package.json" with { type: "json" }
import cli from "./package.json" with { type: "json" }
import next from "../next/package.json" with { type: "json" }
import react from "../react/package.json" with { type: "json" }
import solid from "../solid/package.json" with { type: "json" }

// Publish only installable names, release numbers and peer requirements. A consumer
// can inspect a project before any of these optional hosts has been installed.
const releases = Object.fromEntries(
  [cli, next, react, solid, astro].flatMap((pkg) => [
    [pkg.name, pkg.version],
    ...Object.entries({ ...pkg.dependencies, ...pkg.peerDependencies }).filter(([name]) =>
      name.startsWith("@docs-sdk-dev/"),
    ),
  ]),
)
export default defineConfig({
  define: {
    __DOCS_REQUIREMENTS__: JSON.stringify({
      releases,
      react: react.peerDependencies,
      next: next.peerDependencies,
      solid: solid.peerDependencies,
      astro: astro.peerDependencies,
    }),
  },
})
