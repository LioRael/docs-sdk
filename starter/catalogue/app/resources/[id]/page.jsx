import { notFound } from "next/navigation";
import { DocsPage } from "@docs-sdk-dev/react/server";
import { frameworks, title } from "../../../catalogue.config.mjs";
import { docs, entries } from "../publication.mjs";

export const dynamicParams = false;
export const generateStaticParams = () => entries.map(({ id }) => ({ id }));

export async function generateMetadata({ params }) {
  const { id } = await params;
  return docs.getMetadata(["resources", id]);
}

export default async function Resource({ params }) {
  const { id } = await params;
  const entry = entries.find((resource) => resource.id === id);
  const page = entry && (await docs.getPage(["resources", id]));
  if (!page) notFound();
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
            frameworks: entry.frameworks.map((key) => frameworks[key]),
          },
          presentation: {
            ...page.document.presentation,
            items: {
              ...page.document.presentation?.items,
              frameworks: {
                region: "outline.after",
                variant: "tags",
                label: "Frameworks",
              },
            },
          },
        },
      }}
    />
  );
}
