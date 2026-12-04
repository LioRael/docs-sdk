import { defineContext, defineContextKey } from "@docs-sdk-dev/core/context"

export const frameworkValues = ["solid", "react", "next"] as const
export const defaultFramework = "solid"
export const framework = defineContextKey({
  id: "framework",
  values: frameworkValues,
  default: defaultFramework,
  writable: true,
  url: true,
})

const readingGrants = { read: [framework.id] }

export default defineContext({
  keys: [framework],
  grants: {
    "framework-document": readingGrants,
    "framework-reference-preview": readingGrants,
    "framework-search": readingGrants,
    "framework-search-trace": readingGrants,
  },
})
