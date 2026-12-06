import { defineTemplate } from "@docs-sdk-dev/core/authoring"

export default defineTemplate<{ location: string; interval: number }>({
  id: "inspection",
  sections: {
    interval: {
      title: "Inspection interval",
      content: ({ data }) =>
        `The ${data.location} station verifies the anemometer every ${data.interval} days.`,
    },
  },
})
