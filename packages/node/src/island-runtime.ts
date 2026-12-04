import { readFile } from "node:fs/promises"
import type { ComponentFramework } from "@docs-sdk-dev/core"

const runtimeFiles = {
  solid: "solid.mjs",
  react: "react.mjs",
  vue: "vue.mjs",
  svelte: "svelte.mjs",
} satisfies Record<ComponentFramework, string>

export function isIslandFramework(name: string): name is ComponentFramework {
  return Object.hasOwn(runtimeFiles, name)
}

/** Resolve the source without loading the framework. Hosts bundle it against their own framework installation. */
export function islandRuntimeFile(framework: ComponentFramework) {
  return new URL("../island-runtimes/" + runtimeFiles[framework], import.meta.url)
}

export function islandRuntimeSource(framework: ComponentFramework) {
  return readFile(islandRuntimeFile(framework), "utf8")
}
