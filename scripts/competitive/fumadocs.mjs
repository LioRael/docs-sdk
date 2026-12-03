import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { loader } from "fumadocs-core/source"
import { defineDocs } from "fumadocs-mdx/macro"

const docs = defineDocs({ dir: "content/pages" })
const source = loader(docs.toFumadocsSource(), { baseUrl: "/" })
const pages = source.getPages().map((page) => ({
  route: page.url,
  html: renderToStaticMarkup(createElement(page.data.body)),
}))
console.log(JSON.stringify(pages))
