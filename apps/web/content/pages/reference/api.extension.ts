import { sdkReference } from "@docs-sdk-dev/typescript"
import { apiModuleOverrides } from "./api-modules.js"

export default sdkReference({
  scope: "reference/api",
  symbolScope: "reference",
  packages: [
    "@docs-sdk-dev/astro",
    "@docs-sdk-dev/blood",
    "@docs-sdk-dev/cli",
    "@docs-sdk-dev/core",
    "create-docs-sdk",
    "@docs-sdk-dev/linker",
    "@docs-sdk-dev/next",
    "@docs-sdk-dev/node",
    "@docs-sdk-dev/openapi",
    "@docs-sdk-dev/react",
    "@docs-sdk-dev/reader",
    "@docs-sdk-dev/site",
    "@docs-sdk-dev/solid",
    "@docs-sdk-dev/typescript",
    "@docs-sdk-dev/vite",
    "@docs-sdk-dev/web",
  ],
  modules: apiModuleOverrides,
  locale: "en",
  includeMembers: true,
  topicRouteStyle: { editions: "values", omit: { locale: "en" } },
  messages: "content/pages/reference/api.data.json",
})
