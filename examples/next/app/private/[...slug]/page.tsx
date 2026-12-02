import { notFound } from "next/navigation"
import { DocsPage } from "@docs-sdk-dev/react/server"
import { docs } from "../../../lib/docs"

export default async function PrivatePage({ params }: { params: Promise<{ slug: string[] }> }) {
  const page = await docs.getPrivatePage((await params).slug)
  if (!page) notFound()
  return <DocsPage page={page} link={({ href, ...props }) => <a href={"/private" + href} {...props} />} />
}
