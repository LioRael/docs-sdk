import Link from "next/link";
import { notFound } from "next/navigation";
import { categories, frameworks, title } from "../../catalogue.config.mjs";
import { DocsPage } from "@docs-sdk-dev/react/server";
import { defineTheme } from "@docs-sdk-dev/react/theme";
import { Picker } from "./picker";
import { docs, entries } from "./publication.mjs";

const select = (options, value) =>
  typeof value === "string" && Object.hasOwn(options, value) ? value : "all";

export default async function Resources({ searchParams }) {
  const page = await docs.getPage(["resources"]);
  if (!page) notFound();
  const params = await searchParams;
  const category = select(categories, params.category);
  const framework = select(frameworks, params.framework);
  const selection = { category, framework };
  const matching = entries.filter(
    (entry) =>
      (category === "all" || entry.category === category) &&
      (framework === "all" || entry.frameworks.includes(framework)),
  );
  const groups = Object.entries(categories)
    .map(([id, label]) => ({
      id,
      label,
      entries: matching.filter((entry) => entry.category === id),
    }))
    .filter((group) => group.entries.length);
  const theme = defineTheme({
    slots: {
      "navigation.filters": () => <Picker selection={selection} />,
      "navigation.drawer": () => (
        <div className="docs-navigation-filters" data-docs-nav="drawer-filters">
          <Picker selection={selection} />
        </div>
      ),
    },
  });
  return (
    <DocsPage
      siteTitle={title}
      theme={theme}
      page={{
        ...page,
        outline: groups.map(({ id, label }) => ({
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
                  <section key={group.id}>
                    <h2 id={group.id}>{group.label}</h2>
                    <ul>
                      {group.entries.map((entry) => (
                        <li key={entry.id}>
                          <Link href={"/resources/" + entry.id}>
                            {entry.title}
                          </Link>{" "}
                          — {entry.description}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))
              ) : (
                <p>
                  No resources match these filters.{" "}
                  <Link href="/resources">Clear filters</Link>.
                </p>
              )}
            </div>
          ),
        },
      }}
    />
  );
}
