import { fileURLToPath } from "node:url"
import { buildClient } from "./workbench-compile.js"

/** Read the client bundle shipped with the local development server. */
export function buildWorkbench(root = process.cwd()): Promise<string> {
  return buildClient(fileURLToPath(new URL("../assets/workbench.tsx", import.meta.url)), root)
}

export function buildMathPreview(root: string) {
  return buildClient(fileURLToPath(new URL("../assets/math.ts", import.meta.url)), root, true)
}

export function buildDevToolbar(root = process.cwd()): Promise<string> {
  return buildClient(fileURLToPath(new URL("../assets/dev-toolbar.tsx", import.meta.url)), root)
}
