import { defineComponent } from "@docs-sdk-dev/node/config"
import { access } from "./docs.access.js"

export default {
  ...(process.env.DOCS_ASTRO_PRIVATE === "1" && { access }),
  components: [
    defineComponent({
      name: "DocumentCounter",
      framework: "react",
      activation: "eager",
      props: { value: { type: "number", required: true } },
      web: "document-counter.ts",
      markdown: () => "Increase the local radius.",
    }),
  ],
  site: { title: "Field guide", url: "https://example.test/handbook/" },
}
