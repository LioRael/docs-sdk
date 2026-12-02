import Link from "next/link"
import { notFound, permanentRedirect } from "next/navigation"
import { DocsPage } from "@docs-sdk-dev/react/server"
import { SearchDialog } from "@docs-sdk-dev/react/client"
import { docs } from "../../lib/docs.js"

export const generateStaticParams = docs.generateStaticParams

export async function generateMetadata({ params }) {
  return docs.getMetadata((await params).slug ?? [])
}

export default async function Page({ params }) {
  const { slug = [ "guide", "introduction" ] } = await params
  const redirect = await docs.getRedirect(slug)
  if (redirect) permanentRedirect(redirect)
  const page = await docs.getPage(slug)
  if (!page) notFound()
  return <DocsPage page={page} siteTitle="{{name}}" link={Link}
    search={<SearchDialog endpoint="/api/search" />} />
}
