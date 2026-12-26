import { defineDimension } from "@docs-sdk-dev/core"
import { defineContext, defineContextKey } from "@docs-sdk-dev/core/context"

export const frameworkDimension = defineDimension({
  kind: "preference",
  values: ["solid", "react"],
  default: "solid",
  persistence: "local",
  when: { product: "products/framework" },
  label: "Framework",
  presentation: {
    valueLabels: { solid: "SolidJS", react: "React" },
  },
})
export const integrationDimension = defineDimension({
  kind: "preference",
  values: ["react", "next"],
  default: "react",
  persistence: "local",
  when: { product: "products/framework", framework: "react" },
  label: "Integration",
  presentation: {
    valueLabels: { react: "Pure React", next: "Next.js" },
  },
})

export const hostContexts = {
  solid: { framework: "solid" },
  react: { framework: "react", integration: "react" },
  next: { framework: "react", integration: "next" },
} as const

export const integration = defineContextKey({
  id: "integration",
  values: integrationDimension.values,
  default: integrationDimension.default,
  writable: true,
  url: true,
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
  values: ["new", "existing"],
  default: "new",
  writable: true,
})

const keys = [goal.id, siteGoal.id, sdkGoal.id, project.id]
const hostKeys = [framework.id, integration.id]
const readingGrants = { read: hostKeys }
const projectKeys = [...hostKeys, "packageManager"]

export default defineContext({
  keys: [goal, siteGoal, sdkGoal, project],
  dimensions: projectKeys,
  grants: {
    Tabs: { read: [...keys, ...hostKeys], write: keys },
    ProjectGuide: { read: projectKeys, write: projectKeys },
    "framework-document": readingGrants,
    "framework-reference-preview": readingGrants,
    "framework-search": readingGrants,
    "framework-search-trace": readingGrants,
  },
})
