import { defineContext, defineContextKey } from "@docs-sdk-dev/core/context"
import { defineExtension } from "@docs-sdk-dev/core/extensions"

const style = defineContextKey({
  id: "readingStyle",
  values: ["compact", "detailed"],
  default: "compact",
  writable: true,
  url: false,
  persistence: { adapter: "example/indexed-db", version: 2, migrate: "example/reading-style" },
})

export const sectionDetail = defineContextKey({
  id: "sectionDetail",
  scope: "section",
  values: ["Summary", "Full"],
  default: "Summary",
  writable: true,
  url: false,
  persistence: "local",
})

export default defineExtension({
  id: "example/reading-persistence",
  version: "1.0.0",
  contexts: [
    defineContext({
      keys: [style, sectionDetail],
      grants: { Tabs: { read: [style.id, sectionDetail.id], write: [style.id, sectionDetail.id] } },
    }),
  ],
  persistenceModules: ["./site/reading-persistence.ts"],
})
