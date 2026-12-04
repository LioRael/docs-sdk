---
dimensions: { locale: en }
description: "Open a request-scoped publication and read a document progressively with the framework runtime."
---

# Application and request scopes

Create an application when the host selects a publication, applies access policy, or connects routing, persistence or documentation events. A static or embedded reader with a single view can use [the runtime](/framework/rendering/) directly.

| Scope             | Owns                                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------- |
| Application       | Publication source and host policy. Reopening the source selects a fresh build.                               |
| Request           | Authorized publication view, session-derived context and preferences, pinned build revision and cancellation. |
| Runtime           | Document and search resolution, resource reads, prefetch and cache lifetime.                                  |
| Document instance | Target document and section, anchors, outline, scroll and island lifetime.                                    |

```ts
import { createDocs } from "@docs-sdk-dev/web/application"
import type { RuntimeReader } from "@docs-sdk-dev/web/runtime"

export function documentHandler(
  openPublicPublication: () => Promise<RuntimeReader>,
  authorizePublication: (
    request: Request,
    publicView: RuntimeReader,
  ) => Promise<RuntimeReader | null>,
) {
  const docs = createDocs({
    publication: openPublicPublication,
    host: {
      async access(request, publicView) {
        const view = await authorizePublication(request, publicView)
        return view && { publication: view }
      },
    },
  })

  return async (request: Request) => {
    const scope = await docs.forRequest(request)
    try {
      const page = scope.resolvePage({ identity: { scope: "guide", id: "install" } })
      if (page.status === "exact" || page.status === "fallback") {
        // Render the title and selected section inside this request.
        return { title: page.document.title, section: await page.read("requirements") }
      }
      return { status: page.status }
    } finally {
      scope.dispose()
    }
  }
}
```

Here `openPublicPublication` and `authorizePublication` are host functions. The access hook returns a view already filtered for the request, or `null` to deny it. Build the filtered view from the same revision as the public view. Give each request its own scope and keep its runtime with the request. Call `docs.open()` for a public scope without a request.

## Load only what the view uses

Resolution reads manifest metadata. `document.title` and `metadata` can drive headers and browser metadata before the body arrives. Use `page.read()` for portable Markdown, `page.read(section, { heading })` for a subsection, and `page.loadCompiledDocument()` when a renderer needs compiled content. `page.capabilities` describes the formats and resource data available for the resolved document. Check `page.hasNativeView()` when the host can render a native view. Keep that view on the host that supplied it.

Use `page.toJSON()` for the serializable metadata that the client needs. Keep request read methods and the publication transport on the server. Prefetch a known target through `runtime.prefetch` and pass an abort signal when the target can change. If a particular load fails, the view can retry that read. An open scope retains its revision until the host disposes it and opens another scope.
