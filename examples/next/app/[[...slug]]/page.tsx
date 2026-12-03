import Link from "next/link"
import { notFound } from "next/navigation"
import { ReferencePreview, SearchDialog, ThemeSwitcher } from "@docs-sdk-dev/react/client"
import { defineTheme, DocsPage } from "@docs-sdk-dev/react/server"
import { PreviewBindings } from "../../lib/preview"
import { BadgePlayground, RuntimePlayground } from "../../lib/native-preview"
import { docs } from "../../lib/docs"

export const revalidate = 60

const referenceTheme = defineTheme({ renderers: { heading: { variants: {
  2: ({ node, children }) => <h2 id={node.anchor} data-reference-heading="">{children}</h2>,
} } } })

type Props = { params: Promise<{ slug?: string[] }> }

export function generateStaticParams() {
  return docs.generateStaticParams()
}

export async function generateMetadata({ params }: Props) {
  return docs.getMetadata((await params).slug ?? [])
}

export default async function Page({ params }: Props) {
  const { slug = [] } = await params
  const page = await docs.getPage(slug)
  if (!page) notFound()
  const islands = page.document.sections.some(section => section.artifacts.some(artifact => artifact.islands?.length))
  const reference = page.document.identity.id === "reference"
  const runtime = page.document.identity.id === "runtime"
  return <DocsPage page={page} theme={reference ? referenceTheme : undefined} search={<>
    <SearchDialog endpoint="/api/search" />
    {islands && <PreviewBindings />}
  </>} footer={<>{runtime ? <RuntimePlayground /> : reference && <div className="prose">
    <ReferencePreview title="Installation guide" href="/guide/start#install" endpoint="/api/agent/guide/start?section=body" />
    <BadgePlayground />
  </div>}<footer className="site-footer" data-slot="docs-footer">
    <div className="appearance footer-appearance"><ThemeSwitcher defaultAppearance="light" /></div>
  </footer></>} link={({ href, ...props }) => <Link href={href} {...props} />} />
}
