import { defineMetadata } from "@docs-sdk-dev/core"

const project = {
  "@type": "Organization",
  "@id": "https://docs-sdk.dev/#project",
  name: "Docs SDK",
  url: "https://docs-sdk.dev/",
  sameAs: ["https://github.com/LioRael/docs-sdk"],
  contactPoint: {
    "@type": "ContactPoint",
    contactType: "technical support",
    url: "https://docs-sdk.dev/contact/",
  },
}

export default defineMetadata(
  {
    title: { absolute: "Docs SDK | Open-source documentation toolkit" },
    openGraph: {
      type: "website",
      image: { url: "../../og.png", alt: "Docs SDK — Documentation for the agent era." },
    },
    jsonLd: [
      { "@context": "https://schema.org", ...project },
      {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "Docs SDK",
        url: "https://docs-sdk.dev/",
        applicationCategory: "DeveloperApplication",
        description: "Publish documentation sites, embed guides, and retrieve published Markdown.",
        keywords: ["open-source documentation toolkit", "Markdown documentation"],
        author: { "@id": project["@id"] },
      },
    ],
  },
  { context: { locale: "en" } },
)
