import type { StartServerRenderContext } from "@solidjs/vite-plugin"

export function render(_request: Request, context: StartServerRenderContext) {
  const page = context.renderPage as (() => string) | undefined
  return page
    ? new Response(page(), { headers: { "content-type": "text/html; charset=utf-8" } })
    : new Response(null, { status: 404 })
}
