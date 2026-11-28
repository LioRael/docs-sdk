import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { loader } from "fumadocs-core/source"
import { defineDocs } from "fumadocs-mdx/macro"
import { faqFragment } from "../../content/src/faq-fragment.ts"

const docs = defineDocs({ dir: "content/support" })
const source = loader(docs.toFumadocsSource(), { baseUrl: "/support" })
const pages = await Promise.all(source.getPages().map(async page => {
  const { title, body, getText, info } = page.data
  const html = renderToStaticMarkup(h(body, { components: {
    SupportNote: ({ title, children }) => h("aside", { "aria-label": title }, children),
  } }))
  const fragment = faqFragment(info.path, await getText("raw"))
  return { url: page.url, title, html, markdown: fragment.help, losses: fragment.losses, release: fragment.release }
}))
console.log(JSON.stringify(pages))
