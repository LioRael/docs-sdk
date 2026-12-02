import Link from "next/link"
import { notFound } from "next/navigation"
import { SearchDialog } from "@docs-sdk-dev/react/client"
import { DocsPage } from "@docs-sdk-dev/react/server"
import { PreviewBindings } from "../../lib/preview"
import { docs } from "../../lib/docs"

export const revalidate = 60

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
  return <DocsPage page={page} search={<>
    <SearchDialog endpoint="/api/search" />
    {islands && <PreviewBindings />}
  </>} link={({ href, ...props }) => <Link href={href} {...props} />} />
}
