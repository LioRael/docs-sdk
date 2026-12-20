import { notFound } from "next/navigation"
import { DocsPage } from "@docs-sdk-dev/react/server"
import { title } from "../../../catalogue.config.mjs"
import { catalogue } from "../../../catalogue-model.mjs"
import { docs, entries } from "../publication.mjs"

export const dynamicParams = false
export const generateStaticParams = () => entries.map(({ id }) => ({ id }))

export async function generateMetadata({ params }) {
  const { id } = await params
  return docs.getMetadata(["resources", id])
}

export default async function Resource({ params }) {
  const { id } = await params
  const entry = entries.find((resource) => resource.id === id)
  const page = entry && (await docs.getPage(["resources", id]))
  if (!page) notFound()
  const tags = catalogue.detailTags(entry)
  return (
    <DocsPage
      siteTitle={title}
      page={{
        ...page,
        document: {
          ...page.document,
          meta: {
            ...page.document.meta,
            links: [{ label: "Project website", href: entry.website }],
            ...Object.fromEntries(tags.map(({ key, values }) => [key, values])),
          },
          presentation: {
            ...page.document.presentation,
            items: {
              ...page.document.presentation?.items,
              ...Object.fromEntries(
                tags.map(({ key, label }) => [
                  key,
                  {
                    region: "outline.after",
                    variant: "tags",
                    label,
                  },
                ]),
              ),
            },
          },
        },
      }}
    />
  )
}
