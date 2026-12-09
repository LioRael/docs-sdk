import { fileURLToPath } from "node:url"
import { buildClient } from "./workbench-compile.js"

/** Read the client bundle shipped with the local development server. */
export function buildWorkbench(): Promise<string> {
  return buildClient(fileURLToPath(new URL("../assets/workbench.tsx", import.meta.url)))
}

export function buildDevToolbar(): Promise<string> {
  return buildClient(fileURLToPath(new URL("../assets/dev-toolbar.tsx", import.meta.url)))
}
