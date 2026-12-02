import Link from "next/link"
import { notFound } from "next/navigation"
import { createDocs, openPublication } from "@docs-sdk-dev/next/server"
import { DocsPage } from "@docs-sdk-dev/react/server"

const docs = createDocs({ publicPublication: () => openPublication(".docs-sdk/web-publication.json") })

export const generateStaticParams = docs.generateStaticParams

export async function generateMetadata({ params }) {
  return docs.getMetadata((await params).slug ?? [])
}

export default async function Page({ params }) {
  const { slug = ["guide", "introduction"] } = await params
  const page = await docs.getPage(slug)
  if (!page) notFound()
  return <DocsPage page={page} siteTitle="{{name}}" link={props => <Link {...props} />} />
}
