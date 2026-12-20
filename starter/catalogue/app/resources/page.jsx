import Link from "next/link"
import { notFound } from "next/navigation"
import { title } from "../../catalogue.config.mjs"
import { DocsPage } from "@docs-sdk-dev/react/server"
import { defineTheme } from "@docs-sdk-dev/react/theme"
import { catalogue } from "../../catalogue-model.mjs"
import { Picker } from "./picker"
import { docs, entries } from "./publication.mjs"

export default async function Resources({ searchParams }) {
  const page = await docs.getPage(["resources"])
  if (!page) notFound()
  const selection = catalogue.select(await searchParams)
  const matching = entries.filter((entry) => catalogue.matches(entry, selection))
  const groups = catalogue.groups(matching)
  const theme = catalogue.configured
    ? defineTheme({
        slots: {
          "navigation.filters": () => <Picker selection={selection} />,
          "navigation.drawer": () => (
            <div className="docs-navigation-filters" data-docs-nav="drawer-filters">
              <Picker selection={selection} />
            </div>
          ),
        },
      })
    : undefined
  return (
    <DocsPage
      siteTitle={title}
      theme={theme}
      page={{
        ...page,
        outline: groups
          .filter(({ id }) => id)
          .map(({ id, label }) => ({
            anchor: id,
            text: label,
            level: 2,
          })),
        document: {
          ...page.document,
          nativeView: {
            module: "catalogue",
            layout: "docs",
            bodyOnly: true,
            semantic: true,
          },
        },
        native: {
          default: () => (
            <div className="prose">
              {groups.length ? (
                groups.map((group) => (
                  <section key={group.id ?? "all"}>
                    {group.label && <h2 id={group.id}>{group.label}</h2>}
                    <ul>
                      {group.entries.map((entry) => (
                        <li key={entry.id}>
                          <Link href={"/resources/" + entry.id}>{entry.title}</Link> —{" "}
                          {entry.description}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))
              ) : (
                <p>
                  {catalogue.configured ? (
                    <>
                      No resources match these filters. <Link href="/resources">Clear filters</Link>
                      .
                    </>
                  ) : (
                    "No resources yet."
                  )}
                </p>
              )}
            </div>
          ),
        },
      }}
    />
  )
}
