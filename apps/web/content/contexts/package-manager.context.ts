import { defineContext, defineContextKey } from "@docs-sdk-dev/core/context"

export const packageManager = defineContextKey({
  id: "packageManager",
  values: ["npm", "pnpm", "yarn", "bun"],
  default: "npm",
  writable: true,
  url: true,
  persistence: "local",
})

export default defineContext({
  keys: [packageManager],
  dimensions: [packageManager],
  preferences: [packageManager],
})
