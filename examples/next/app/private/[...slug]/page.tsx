import { notFound, redirect } from "next/navigation"
import { DocsPage } from "@docs-sdk-dev/react/server"
import { SearchDialog } from "@docs-sdk-dev/react/client"
import { docs } from "../../../lib/docs"

type Props = {
  params: Promise<{ slug: string[] }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}
const pathFor = (slug: readonly string[]) =>
  "/private/" + slug.map((part) => encodeURIComponent(part)).join("/")
const origin = () => process.env.DOCS_PUBLIC_ORIGIN ?? "http://localhost:3000"

async function requestPage({ params, searchParams }: Props) {
  const [{ slug }, query] = await Promise.all([params, searchParams])
  const url = new URL(pathFor(slug), origin())
  for (const [name, values] of Object.entries(query))
    for (const value of Array.isArray(values) ? values : [values])
      if (value !== undefined) url.searchParams.append(name, value)
  return { slug, view: await docs.forPage(url) }
}

export async function generateMetadata(props: Props) {
  const { slug, view } = await requestPage(props)
  return view.getMetadata(["private", ...slug])
}

export default async function PrivatePage(props: Props) {
  const { slug, view } = await requestPage(props)
  const path = ["private", ...slug]
  const page = await view.getPage(path)
  if (!page) {
    const destination = view.getRedirect(path)
    if (destination) redirect(destination)
    notFound()
  }
  return <DocsPage page={page} search={<SearchDialog endpoint="/api/search" />} />
}
