import { apiReferencePreset } from "@docs-sdk-dev/openapi"

export default apiReferencePreset("content/pages/reference/backup.openapi.json", {
  scope: "reference/backup-api",
  context: { locale: "en" },
  messages: "content/pages/reference/backup.data.json",
})
