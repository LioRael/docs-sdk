import { defineContext, defineContextKey } from "@docs-sdk-dev/core/context"

export const goalChoices = ["Site", "Site SSR", "Framework", "SDK"] as const
export const goal = defineContextKey({
  id: "goal",
  values: goalChoices,
  default: "Site",
  writable: true,
})
export const project = defineContextKey({
  id: "project",
  values: ["New project", "Existing project"],
  default: "New project",
  writable: true,
})

export default defineContext({
  keys: [goal, project],
  grants: { Tabs: { read: [goal.id, project.id], write: [goal.id, project.id] } },
})
