export async function serveSite(
  ...args: Parameters<typeof import("@docs-sdk-dev/site/server").serveSite>
) {
  return (await import("@docs-sdk-dev/site/server")).serveSite(...args)
}
