import { docs, renderDocsPage } from "../../lib/docs-page"

export const revalidate = 60

type Props = { params: Promise<{ slug: string[] }> }

export function generateStaticParams() {
  return docs.generateStaticParams({ excludeNative: true })
}

export async function generateMetadata({ params }: Props) {
  return docs.getMetadata((await params).slug)
}

export default async function Page({ params }: Props) {
  return renderDocsPage(await docs.getPage((await params).slug))
}
