import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { loader } from "fumadocs-core/source"
import { pageSchema } from "fumadocs-core/source/schema"
import { defineDocs } from "fumadocs-mdx/macro"
import { isDocsError } from "@docs-sdk-dev/core"
import { faqFragment } from "../../content/src/faq-fragment.ts"
import { createFetchServer } from "../../react/src/node-server.ts"

const docs = defineDocs({
  dir: "content/support",
  docs: {
    // The schema context receives the MDX before compilation, including its original frontmatter.
    schema: ({ source }) => pageSchema.transform((data) => ({ ...data, docsSdkSource: source })),
  },
})
const source = loader(docs.toFumadocsSource(), { baseUrl: "/support" })
const pages = source.getPages().map((page) => {
  const { title, body, docsSdkSource, info } = page.data
  const html = renderToStaticMarkup(
    h(body, {
      components: {
        SupportNote: ({ title, children }) =>
          h("details", null, h("summary", null, title), children),
      },
    }),
  )
  const host = { url: page.url, title, html }
  try {
    const fragment = faqFragment(info.path, docsSdkSource)
    return { ...host, markdown: fragment.help, losses: fragment.losses, release: fragment.release }
  } catch (error) {
    if (!isDocsError(error) || error.code !== "DOCS_PROJECTION_MISSING") throw error
    return { ...host, diagnostic: error.diagnostic() }
  }
})

if (process.argv.includes("--serve")) {
  const byUrl = new Map(pages.map((page) => [page.url, page]))
  const server = createFetchServer("http://localhost", async (request) => {
    const url = new URL(request.url)
    const page = byUrl.get(url.pathname)
    if (!page) return new Response(null, { status: 404 })
    if (url.searchParams.get("format") === "markdown") {
      if (page.diagnostic) return Response.json(page.diagnostic, { status: 406 })
      return new Response(page.markdown, {
        headers: { "Content-Type": "text/markdown; charset=utf-8" },
      })
    }
    const html = h(
      "html",
      { lang: "en" },
      h("head", null, h("title", null, page.title)),
      h(
        "body",
        null,
        h(
          "main",
          null,
          h("h1", null, page.title),
          h("article", { dangerouslySetInnerHTML: { __html: page.html } }),
          !page.diagnostic &&
            h(
              "a",
              { href: "?format=markdown", rel: "alternate", type: "text/markdown" },
              "Read as Markdown",
            ),
        ),
      ),
    )
    return new Response("<!doctype html>" + renderToStaticMarkup(html), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    })
  })
  server.listen(Number(process.env.PORT ?? 4184), "127.0.0.1", () => {
    const origin = "http://127.0.0.1:" + server.address().port
    console.log(origin + (pages[0]?.url ?? "/"))
    process.send?.(origin)
  })
} else {
  console.log(JSON.stringify(pages))
}
