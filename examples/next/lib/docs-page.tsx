import Link from "next/link"
import { notFound } from "next/navigation"
import { ReferencePreview, SearchDialog, ThemeSwitcher } from "@docs-sdk-dev/react/client"
import { Heading } from "@docs-sdk-dev/react/content"
import { defineTheme, DocsPage, type PresentedPage } from "@docs-sdk-dev/react/server"
import { PreviewBindings } from "./preview"
import { BadgePlayground, RuntimePlayground } from "./native-preview"
export { docs } from "./docs"

const referenceTheme = defineTheme({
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

export function renderDocsPage(page: PresentedPage | null) {
  if (!page) notFound()
  const islands = page.document.sections.some((section) =>
    section.artifacts.some((artifact) => artifact.islands?.length),
  )
  const reference = page.document.identity.id === "reference"
  const runtime = page.document.identity.id === "runtime"
  return (
    <DocsPage
      page={page}
      theme={reference ? referenceTheme : undefined}
      search={
        <>
          <SearchDialog endpoint="/api/search" />
          {islands && <PreviewBindings />}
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
          <footer className="site-footer" data-slot="docs-footer">
            <div className="appearance footer-appearance">
              <ThemeSwitcher defaultAppearance="light" />
            </div>
          </footer>
        </>
      }
      link={({ href, ...props }) => <Link href={href} {...props} />}
    />
  )
}
