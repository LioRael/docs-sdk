import { defineCollection, defineTemplate } from "@docs-sdk-dev/core/authoring"
import { inlineSource } from "@docs-sdk-dev/core/sources"

export default defineCollection({
  id: "station-instruments",
  scope: "guide/reference-inputs/instruments",
  from: inlineSource(() => [
    { id: "pressure", title: "Pressure instrument", data: { code: "BAR-16" } },
  ]),
  template: defineTemplate<{ code: string }>({
    id: "instrument-code",
    source: "content/pages/guide/reference-inputs/stations.collection.ts",
    sections: {
      identifier: {
        title: "Instrument identifier",
        content: ({ data }) => "The identifier is " + data.code + ".",
      },
    },
  }),
})
