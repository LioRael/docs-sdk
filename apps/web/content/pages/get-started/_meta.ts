import { defineMeta, nav } from "@docs-sdk-dev/site/config"

export default defineMeta({
  title: { en: "Get Started", "zh-CN": "快速入门" },
  pages: [
    "introduction",
    "quick-start",
    "installation",
    "concepts",
    "project-structure",
    nav.auto(),
  ],
})
