import { render } from "@solidjs/web"
import { DocsLayout } from "@docs-sdk-dev/framework-solid/theme"
import Archive from "@docs-sdk-dev/example-reading-themes/archive"
import Scrub from "@docs-sdk-dev/example-reading-themes/scrub"
import { mountTheme } from "@docs-sdk-dev/example-reading-themes/client"

const query = new URLSearchParams(location.search)
const route = location.pathname + location.search
const article = { identity: { scope: "help", id: "delivery", dimensions: {} }, title: "Delivery help", route }
const chapters = [{ id: "inspect", title: "Inspect the queue" }, { id: "verify", title: "Verify delivery" }]
const props: Parameters<typeof DocsLayout>[0] = {
  document: article, siteTitle: "Delivery console", locale: "en",
  navigation: { groups: [{ scope: "help", label: "Help", items: [{ entity: "document:help/delivery", title: article.title, route, current: true }] }],
    sections: [], editions: [], switchers: [] },
  regions: {
    header: () => <header>Delivery console</header>,
    navigation: () => <nav aria-label="Help"><a href={route}>Delivery help</a></nav>,
    article: () => <article><h1>{article.title}</h1>{chapters.map(chapter => <h2 id={chapter.id}>{chapter.title}</h2>)}</article>,
    outline: () => <nav aria-label="Chapters">{chapters.map(chapter => <a href={"#" + chapter.id}>{chapter.title}</a>)}</nav>,
    footer: () => <footer>Delivery operations</footer>, search: () => null,
  },
}
const root = document.getElementById("help")!
const abort = new AbortController()
const theme = query.get("theme") === "archive" ? Archive : Scrub
const dispose = render(() => <DocsLayout {...props} surface="embedded" theme={theme} />, root)
if (theme === Scrub) mountTheme(root, abort.signal)
import.meta.hot?.dispose(() => { abort.abort(); dispose() })
