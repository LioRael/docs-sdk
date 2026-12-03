import { notFound, redirect } from "next/navigation"
import { DocsPage } from "@docs-sdk-dev/react/server"
import { SearchDialog } from "@docs-sdk-dev/react/client"
import { docs } from "../../../lib/docs"

type Props = { params: Promise<{ slug: string[] }> }
const pathFor = (slug: readonly string[]) =>
  "/private/" + slug.map((part) => encodeURIComponent(part)).join("/")
const origin = () => process.env.DOCS_PUBLIC_ORIGIN ?? "http://localhost:3000"

export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  const view = await docs.forPage(new URL(pathFor(slug), origin()))
  return { ...view.getMetadata(["private", ...slug]), robots: { index: false, follow: false } }
}

export default async function PrivatePage({ params }: Props) {
  const { slug } = await params
  const view = await docs.forPage(new URL(pathFor(slug), origin()))
  const path = ["private", ...slug]
  const page = await view.getPage(path)
  if (!page) {
    const destination = view.getRedirect(path)
    if (destination) redirect(destination)
    notFound()
  }
  return <DocsPage page={page} search={<SearchDialog endpoint="/api/search" />} />
}
