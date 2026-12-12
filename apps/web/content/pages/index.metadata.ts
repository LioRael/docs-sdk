import { defineMetadata } from "@docs-sdk-dev/core"
import { projectSchema } from "./_parts/project-schema.js"

export default defineMetadata({
  title: { absolute: "Docs SDK | Documentation framework for agents and developers" },
  jsonLd: projectSchema("en"),
  openGraph: {
    type: "website",
    image: { url: "../og.png", alt: "Docs SDK — Documentation for the agent era." },
  },
})
