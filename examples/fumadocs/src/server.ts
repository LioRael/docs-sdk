import { pathToFileURL } from "node:url"
import { createElement as h } from "react"
import {
  createStaticHandler,
  createStaticRouter,
  isRouteErrorResponse,
  StaticRouterProvider,
  useLoaderData,
  useRouteError,
  type LoaderFunctionArgs,
} from "react-router"
import { renderToStaticMarkup } from "react-dom/server"
import { flattenTree } from "fumadocs-core/page-tree"
import { loader, type MetaData, type StaticSource } from "fumadocs-core/source"
import { projectContent } from "@docs-sdk-dev/core/content"
import type { ApiOperation } from "@docs-sdk-dev/openapi"
import { faqFragment } from "../../content/src/faq-fragment.ts"
import { createFetchServer } from "../../react/src/node-server.js"
import { readCatalog } from "./coverage.ts"
import { helpSource } from "./help.ts"

export async function handbook(faqFile: string, specFile: string) {
  const [help, spec] = await Promise.all([
    helpSource(faqFile, "support/licensing"),
    readCatalog(specFile),
  ])
  const api: StaticSource<{
    pageData: { title: string; operation: ApiOperation }
    metaData: MetaData
  }> = {
    files: spec.operations.map((operation) => {
      const slug = encodeURIComponent(operation.operationId).replaceAll(".", "%2E")
      return {
        type: "page",
        path: `api/${slug}.md`,
        slugs: ["api", slug],
        data: { title: operation.summary || operation.operationId, operation },
      }
    }),
  }
  if (new Set(spec.operations.map((op) => op.operationId)).size !== spec.operations.length)
    throw new Error(`Duplicate operationId in ${specFile}`)
  const source = loader({ help, api }, { baseUrl: "/handbook" })
  const links = flattenTree(source.getPageTree().children).map((item) =>
    h("li", { key: item.url }, h("a", { href: item.url }, item.name)),
  )
  const lookup = (path: string) => source.getPageByHref(path)?.page
  function loadPage({ request }: LoaderFunctionArgs) {
    const path = new URL(request.url).pathname
    const page = lookup(path)
    if (!page && path !== "/handbook") throw new Response("Page not found", { status: 404 })
    return page ?? null
  }
  function HandbookPage() {
    const page = useLoaderData<typeof loadPage>()
    const title = page?.data.title ?? "Handbook"
    let body
    if (page?.type === "api") {
      const operation = page.data.operation
      body = h(
        "section",
        null,
        h("code", null, operation.method + " " + operation.path),
        h("p", null, operation.description),
        h("h2", null, "Responses"),
        h(
          "dl",
          null,
          operation.responses.map((response) =>
            h(
              "div",
              { key: response.status },
              h("dt", null, response.status),
              h("dd", null, response.description),
            ),
          ),
        ),
      )
    } else if (page?.type === "help") {
      const { html } = faqFragment(page.data.file, page.data.markdown)
      body = h(
        "div",
        null,
        h("article", { dangerouslySetInnerHTML: { __html: html } }),
        h(
          "a",
          { href: page.url + "?format=markdown", rel: "alternate", type: "text/markdown" },
          "Read as Markdown",
        ),
      )
    }
    return h(
      "html",
      { lang: "en" },
      h("head", null, h("meta", { charSet: "utf-8" }), h("title", null, title)),
      h(
        "body",
        null,
        h("nav", { "aria-label": "Handbook" }, h("ul", null, links)),
        h("main", null, h("h1", null, title), body),
      ),
    )
  }
  function HandbookError() {
    const error = useRouteError()
    const message =
      isRouteErrorResponse(error) && error.status === 404
        ? "Page not found"
        : "Unable to load handbook"
    return h(
      "html",
      { lang: "en" },
      h("head", null, h("title", null, message)),
      h("body", null, h("main", null, h("h1", null, message))),
    )
  }
  const handler = createStaticHandler([
    {
      path: "/handbook/*",
      loader: loadPage,
      Component: HandbookPage,
      ErrorBoundary: HandbookError,
    },
  ])
  return async (request: Request) => {
    const url = new URL(request.url)
    if (url.searchParams.get("format") === "markdown") {
      const page = lookup(url.pathname)
      if (!page && url.pathname !== "/handbook") return new Response(null, { status: 404 })
      if (page?.type !== "help") return new Response(null, { status: 406 })
      const title = projectContent({
        schemaVersion: 1,
        blocks: [
          { type: "heading", depth: 1, children: [{ type: "text", value: page.data.title }] },
        ],
      }).markdown.trimEnd()
      const { help } = faqFragment(page.data.file, page.data.markdown)
      const body = request.method === "HEAD" ? null : title + "\n\n" + help
      return new Response(body, { headers: { "Content-Type": "text/markdown; charset=utf-8" } })
    }
    const context = await handler.query(request)
    if (context instanceof Response) return context
    const router = createStaticRouter(handler.dataRoutes, context)
    const html =
      request.method === "HEAD"
        ? null
        : "<!doctype html>" +
          renderToStaticMarkup(h(StaticRouterProvider, { router, context, hydrate: false }))
    return new Response(html, {
      status: context.statusCode,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const origin = "http://127.0.0.1:4183"
  const handler = await handbook(
    "tests/fixtures/fumadocs/content/docs/faq.md",
    "apps/playground/content/api/components.openapi.json",
  )
  createFetchServer(origin, handler).listen(4183, "127.0.0.1", () =>
    console.log(origin + "/handbook"),
  )
}
