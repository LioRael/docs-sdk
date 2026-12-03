import { sdkReference } from "@docs-sdk-dev/typescript"
import { apiModules } from "./api-modules.js"

export default sdkReference({
  scope: "reference/api",
  symbolScope: "reference",
  modules: apiModules,
})
