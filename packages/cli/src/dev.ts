export type { DevMessage, DevServer } from "@docs-sdk-dev/site/dev"

export async function serveDev(
  ...args: Parameters<typeof import("@docs-sdk-dev/site/dev").serveDev>
) {
  return (await import("@docs-sdk-dev/site/dev")).serveDev(...args)
}
export async function servePreview(
  ...args: Parameters<typeof import("@docs-sdk-dev/site/dev").servePreview>
) {
  return (await import("@docs-sdk-dev/site/dev")).servePreview(...args)
}
