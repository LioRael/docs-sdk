import { pathToFileURL } from "node:url"
import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { flattenTree } from "fumadocs-core/page-tree"
import { loader, type MetaData, type StaticSource } from "fumadocs-core/source"
import type { ApiOperation } from "@docs-sdk-dev/openapi"
import { faqFragment } from "../../content/src/faq-fragment.ts"
import { createFetchServer } from "../../react/src/node-server.js"
import { readCatalog } from "./coverage.ts"
import { helpSource } from "./help.ts"

export async function handbook(faqFile: string, specFile: string) {
  const [help, spec] = await Promise.all([helpSource(faqFile, "support/licensing"), readCatalog(specFile)])
  const api: StaticSource<{ pageData: { title: string; operation: ApiOperation }; metaData: MetaData }> = {
    files: spec.operations.map(operation => {
      const slug = encodeURIComponent(operation.operationId).replaceAll(".", "%2E")
      return { type: "page", path: `api/${slug}.md`, slugs: ["api", slug], data: { title: operation.summary || operation.operationId, operation } }
    }),
  }
  if (new Set(spec.operations.map(op => op.operationId)).size !== spec.operations.length)
    throw new Error(`Duplicate operationId in ${specFile}`)
  const source = loader({ help, api }, { baseUrl: "/handbook" })
  const links = flattenTree(source.getPageTree().children).map(item => h("li", { key: item.url }, h("a", { href: item.url }, item.name)))
  return async (request: Request) => {
    const path = new URL(request.url).pathname
    const page = source.getPageByHref(path)?.page
    if (!page && path !== "/handbook") return new Response(null, { status: 404 })
    const title = page?.data.title ?? "Handbook"
    let body
    if (page?.type === "api") {
      const operation = page.data.operation
      body = h("section", null, h("code", null, operation.method + " " + operation.path), h("p", null, operation.description),
        h("h2", null, "Responses"), h("dl", null, operation.responses.map(response => h("div", { key: response.status },
          h("dt", null, response.status), h("dd", null, response.description)))))
    } else if (page?.type === "help") {
      const { html } = faqFragment(page.data.file, page.data.markdown)
      body = h("article", { dangerouslySetInnerHTML: { __html: html } })
    }
    const html = renderToStaticMarkup(h("html", { lang: "en" }, h("head", null, h("meta", { charSet: "utf-8" }), h("title", null, title)),
      h("body", null, h("nav", { "aria-label": "Handbook" }, h("ul", null, links)), h("main", null, h("h1", null, title), body))))
    return new Response(request.method === "HEAD" ? null : "<!doctype html>" + html, { headers: { "Content-Type": "text/html; charset=utf-8" } })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const origin = "http://127.0.0.1:4183"
  const handler = await handbook("tests/fixtures/fumadocs/content/docs/faq.md", "content/api/components.openapi.json")
  createFetchServer(origin, handler).listen(4183, "127.0.0.1", () => console.log(origin + "/handbook"))
}
