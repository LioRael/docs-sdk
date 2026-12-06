import { defineExtension } from "@docs-sdk-dev/core/extensions"
import { defineSource } from "@docs-sdk-dev/core/sources"

export default defineExtension({
  id: "fixture/reference-reading",
  version: "1.0.0",
  sources: [
    defineSource({
      sourceId: "reference-instruments",
      implementationRevision: "1",
      inputs: [],
      load: () => ({
        facts: [],
        assets: [
          {
            path: "resource-assets/reference-reading/pressure-dial.svg",
            bytes: new TextEncoder().encode(
              '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 24" width="40" height="24">' +
                '<title>Pressure instrument dial</title><circle cx="20" cy="12" r="10" fill="white" stroke="black"/>' +
                '<path d="M20 12l5-5" fill="none" stroke="black"/></svg>',
            ),
          },
        ],
      }),
    }),
  ],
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
