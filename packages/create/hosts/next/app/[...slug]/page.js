import { docs, renderDocsPage } from "../../lib/docs-page.js"

export function generateStaticParams() {
  return docs.generateStaticParams({ excludeNative: true })
}

export async function generateMetadata({ params }) {
  return docs.getMetadata((await params).slug)
}

export default async function Page({ params }) {
  return renderDocsPage(await docs.getPage((await params).slug))
}
