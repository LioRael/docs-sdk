import { readFile } from "node:fs/promises"

/** Read the client bundle shipped with the local development server. */
export function buildWorkbench(): Promise<string> {
  return readFile(new URL("../dist/workbench-client.js", import.meta.url), "utf8")
}

export function buildDevToolbar(): Promise<string> {
  return readFile(new URL("../dist/dev-toolbar-client.js", import.meta.url), "utf8")
}
