import { useLoader, type LoaderProps } from "one"
import { docs } from "../lib/docs"
import { DocsRoute } from "../lib/docs-page"

export function generateStaticParams() {
  return docs.generateStaticParams({ excludeNative: true })
}

export async function loader({ params }: LoaderProps<{ slug: string[] }>) {
  return docs.loadPage(params.slug)
}

export default function Page() {
  return <DocsRoute data={useLoader(loader)} />
}
