import { sdkReference } from "@docs-sdk-dev/typescript"
import { apiModules } from "./api-modules.js"

export default sdkReference({
  scope: "reference/api",
  symbolScope: "reference",
  modules: apiModules,
  locale: "en",
  includeMembers: true,
  messages: "content/pages/reference/api.data.json",
})
