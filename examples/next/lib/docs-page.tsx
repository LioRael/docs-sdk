import { notFound } from "next/navigation"
import { ReferencePreview, SearchDialog, ThemeSwitcher } from "@docs-sdk-dev/react/client"
import { Heading } from "@docs-sdk-dev/react/content"
import {
  composeThemes,
  defineTheme,
  DocsPage,
  type IslandPreviews,
  type PresentedPage,
} from "@docs-sdk-dev/react/server"
import Link from "next/link"
import { IslandNavigationLink } from "@docs-sdk-dev/next/client"
import { DocsMetadata } from "@docs-sdk-dev/next/server"
import DocumentSession from "./document-session"
import { PreviewBindings } from "./preview"
import { BadgePlayground, RuntimePlayground } from "./native-preview"
import { vuePreview } from "../site/vue-preview"
import { askAiTheme } from "@docs-sdk-dev/react/ask-ai"
import { bannerTheme } from "@docs-sdk-dev/react/banner"
import { imageZoomTheme } from "@docs-sdk-dev/react/image-zoom"
import { pageActionsTheme } from "@docs-sdk-dev/react/page-actions"
export { docs } from "./docs"

// The opt-in plugins the Site offers, with the same markup and styles.
const siteTheme = defineTheme({
  extends: composeThemes(
    bannerTheme({
      id: "example-v1",
      message: "This example runs every opt-in plugin.",
      link: { href: "/guide/types/", text: "See types in code" },
    }),
    pageActionsTheme({ placement: "outline" }),
    imageZoomTheme(),
    askAiTheme({ endpoint: "/api/ask" }),
  ),
})

// Instance state controls belong to the document, not the fixed-size search row.
const sessionTheme = defineTheme({
  extends: siteTheme,
  slots: {
    "article.before": ({ document }) => <DocumentSession key={document.key} />,
  },
})

const referenceTheme = defineTheme({
  extends: siteTheme,
  renderers: {
    heading: {
      variants: {
        2: ({ node, children, renderDefault }) =>
          node.anchor ? (
            <Heading.Root depth={2} anchor={node.anchor} data-reference-heading="">
              {children}
            </Heading.Root>
          ) : (
            renderDefault()
          ),
      },
    },
  },
})

const islandPreviews: IslandPreviews = {
  VueCounter: {
    ...vuePreview,
    async render(props) {
      const [{ createSSRApp }, { renderToString }, { default: Counter }] = await Promise.all([
        import("vue"),
        import("vue/server-renderer"),
        import("../site/vue-counter.vue"),
      ])
      return renderToString(createSSRApp(Counter, props))
    },
  },
}

export function renderDocsPage(page: PresentedPage | null) {
  if (!page) notFound()
  const islands = page.document.sections.some((section) =>
    section.artifacts.some((artifact) => artifact.islands?.length),
  )
  const reference = page.document.identity.id === "reference"
  const runtime = page.document.identity.id === "runtime"
  const session = page.document.identity.id === "document-session"
  return (
    <>
      <DocsMetadata metadata={page.metadata} />
      <DocsPage
        page={page}
        islandPreviews={islandPreviews}
        appearance={runtime ? "outline" : undefined}
        theme={reference ? referenceTheme : session ? sessionTheme : siteTheme}
        headerActions={
          <a
            className="ui-repository"
            href="https://github.com/LioRael/docs-sdk"
            aria-label="GitHub"
          >
            Git
          </a>
        }
        search={
          <>
            <SearchDialog endpoint="/api/search" />
            {!session && islands && <PreviewBindings key={page.document.key} />}
          </>
        }
        footer={
          <>
            {runtime ? (
              <RuntimePlayground />
            ) : (
              reference && (
                <div className="prose">
                  <ReferencePreview
                    title="Installation guide"
                    href="/guide/start#install"
                    endpoint="/api/agent/guide/start?section=body"
                  />
                  <BadgePlayground />
                </div>
              )
            )}
            {!runtime && (
              <footer className="site-footer" data-slot="docs-footer">
                <div className="appearance footer-appearance">
                  <ThemeSwitcher defaultAppearance="light" />
                </div>
              </footer>
            )}
          </>
        }
        link={(props) =>
          props.rel === "next" ? (
            <IslandNavigationLink {...props} endpoint="/api/island-preloads" />
          ) : (
            <Link {...props} />
          )
        }
      />
    </>
  )
}
