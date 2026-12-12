import { errorReference } from "@docs-sdk-dev/core/authoring"

export default errorReference({
  scope: "reference/errors",
  catalogs: [
    { source: "content/pages/reference/diagnostics.md", dimensions: { locale: "en" } },
    {
      source: "content/pages/reference/@locale=zh-CN/diagnostics.md",
      dimensions: { locale: "zh-CN" },
    },
  ],
})
