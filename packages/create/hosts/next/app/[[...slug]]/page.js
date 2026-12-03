import Link from "next/link"
import { notFound } from "next/navigation"
import { DocsPage } from "@docs-sdk-dev/react/server"
import { SearchDialog, ThemeSwitcher } from "@docs-sdk-dev/react/client"
import { docs } from "../../lib/docs.js"

const home = ["guide", "introduction"]

export async function generateStaticParams() {
  return [{ slug: [] }, ...await docs.generateStaticParams()]
}

export async function generateMetadata({ params }) {
  return docs.getMetadata((await params).slug ?? home)
}

export default async function Page({ params }) {
  const { slug = home } = await params
  const page = await docs.getPage(slug)
  if (!page) notFound()
  return <DocsPage page={page} siteTitle="{{name}}" link={Link}
    search={<SearchDialog endpoint="/api/search" />}
    footer={<footer className="site-footer" data-slot="docs-footer">
      <div className="appearance footer-appearance"><ThemeSwitcher /></div>
    </footer>} />
}
