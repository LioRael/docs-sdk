import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { cmsTemplate, contentfulEntries, sanityDocuments } from "@docs-sdk-dev/core/sources"

export default {
  publication: { targets: ["markdown", "semantic"] },
  collections: [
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
