import { defineExtension } from "@docs-sdk-dev/core/extensions"

export default defineExtension({
  id: "fixture/reference-reading",
  version: "1.0.0",
  dimensions: {
    inspectionMode: {
      kind: "preference",
      values: ["desk", "field"],
      default: "desk",
    },
    inspectionDetail: {
      kind: "preference",
      values: ["summary", "calibration"],
      default: "summary",
      when: { inspectionMode: "field" },
    },
  },
})
