import type { JsonValue } from "@docs-sdk-dev/reader/content-schema"

const url = "https://docs-sdk.dev/"
const id = url + "#project"

export function projectSchema(locale: "en" | "zh-CN"): readonly JsonValue[] {
  const chinese = locale === "zh-CN"
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": id,
      name: "Docs SDK",
      url,
      sameAs: ["https://github.com/LioRael/docs-sdk"],
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "technical support",
        url: url + "contact/",
        availableLanguage: ["en", "zh-CN"],
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      "@id": url + "#software",
      name: "Docs SDK",
      url,
      inLanguage: locale,
      applicationCategory: "DeveloperApplication",
      description: chinese
        ? "面向开发者和 AI Agent 的开源文档框架。"
        : "An open-source documentation framework for developers and AI agents.",
      keywords: [chinese ? "文档框架" : "documentation framework"],
      author: { "@id": id },
    },
  ]
}
