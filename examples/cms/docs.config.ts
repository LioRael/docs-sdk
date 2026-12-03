import { defineCollection } from "@docs-sdk-dev/core/authoring"
import {
  cmsTemplate,
  contentfulEntries,
  notionBlocks,
  sanityDocuments,
} from "@docs-sdk-dev/core/sources"

export default {
  publication: { targets: ["markdown", "semantic"] },
  collections: [
    defineCollection({
      id: "handbook",
      from: notionBlocks({
        file: "sources/notion/snapshot.json",
        id: "handoff",
        title: "Operator handoff",
      }),
      template: cmsTemplate(),
    }),
    defineCollection({
      id: "articles",
      from: sanityDocuments({ file: "sources/sanity/snapshot.json" }),
      template: cmsTemplate(),
    }),
    defineCollection({
      id: "help",
      from: contentfulEntries({ file: "sources/contentful/snapshot.json" }),
      template: cmsTemplate(),
    }),
  ],
}
