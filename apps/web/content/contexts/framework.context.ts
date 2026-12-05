import { defineDimension } from "@docs-sdk-dev/core"
import { defineContext, defineContextKey } from "@docs-sdk-dev/core/context"

export const frameworkDimension = defineDimension({
  kind: "preference",
  values: ["solid", "react", "next"],
  default: "solid",
  persistence: "local",
  when: { product: "products/framework" },
  label: "Framework",
  presentation: {
    regions: ["header"],
    valueLabels: { solid: "SolidJS", react: "React", next: "Next.js" },
  },
})
export const frameworkValues = frameworkDimension.values
export const framework = defineContextKey({
  id: "framework",
  values: frameworkValues,
  default: frameworkDimension.default,
  writable: true,
  url: true,
})

export const goals = {
  site: ["site-static", "site-ssr"],
  framework: ["framework"],
  sdk: ["sdk-read", "sdk-publish"],
} as const

export const goal = defineContextKey({
  id: "goal",
  values: [...goals.site, ...goals.framework, ...goals.sdk],
  default: "site-static",
  writable: true,
})

export const siteGoal = defineContextKey({
  id: "site-goal",
  values: goals.site,
  default: "site-static",
  writable: true,
})
export const sdkGoal = defineContextKey({
  id: "sdk-goal",
  values: goals.sdk,
  default: "sdk-read",
  writable: true,
})
export const project = defineContextKey({
  id: "project",
  values: ["New project", "Existing project"],
  default: "New project",
  writable: true,
})

const keys = [goal.id, siteGoal.id, sdkGoal.id, project.id]
const readingGrants = { read: [framework.id] }

export default defineContext({
  keys: [goal, siteGoal, sdkGoal, project],
  dimensions: [framework.id],
  grants: {
    Tabs: { read: [...keys, framework.id], write: keys },
    "framework-document": readingGrants,
    "framework-reference-preview": readingGrants,
    "framework-search": readingGrants,
    "framework-search-trace": readingGrants,
  },
})
