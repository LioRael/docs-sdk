import { defineCollection, postTemplate } from "@docs-sdk-dev/core/authoring"
import { DocsError } from "@docs-sdk-dev/core"

const source = "content/articles.json"
export default {
  collections: [
    defineCollection({
      id: "help",
      template: postTemplate(),
      async from({ read, scope }) {
        const snapshot = await read(source)
        const data = JSON.parse(snapshot.text)
        if (data?.schemaVersion !== 1 || !Array.isArray(data.articles))
          throw new DocsError("HELP_SNAPSHOT_INVALID", "Expected a version 1 article export.", {
            source,
          })
        return data.articles.map((row: { id?: unknown; title?: unknown; body?: unknown }) => {
          if (
            !row ||
            typeof row.id !== "string" ||
            typeof row.title !== "string" ||
            typeof row.body !== "string"
          )
            throw new DocsError(
              "HELP_SNAPSHOT_INVALID",
              "Expected article ID, title and body strings.",
              { source },
            )
          return {
            id: row.id,
            title: row.title,
            source,
            data: { body: row.body },
            entities: [
              {
                id: "article:" + scope + "/" + row.id,
                type: "article",
                data: { title: row.title },
                provenance: [
                  {
                    source,
                    revision: snapshot.revision,
                    symbol: row.id,
                    evidence: "extracted" as const,
                  },
                ],
              },
            ],
          }
        })
      },
    }),
  ],
}
