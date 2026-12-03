import { defineCollection, defineSource } from "@docs-sdk-dev/core/authoring"

const directory = "content/pages/framework/components/"
const groups: Record<string, Record<"en" | "zh-CN", string>> = {
  content: { en: "Content", "zh-CN": "内容" },
  code: { en: "Code", "zh-CN": "代码" },
  disclosure: { en: "Disclosure", "zh-CN": "展开与折叠" },
  references: { en: "References", "zh-CN": "参考资料" },
  navigation: { en: "Navigation", "zh-CN": "导航" },
  reading: { en: "Reading", "zh-CN": "阅读" },
  examples: { en: "Interactive examples", "zh-CN": "交互示例" },
  document: { en: "Document experience", "zh-CN": "文档阅读体验" },
}

const references = defineSource({
  discover(context) {
    return Object.keys(groups).flatMap((group) =>
      (["en", "zh-CN"] as const).flatMap((locale) => {
        const prefix = directory + group + (locale === "en" ? "/" : "/@locale=zh-CN/")
        return context.glob(prefix + "*.mdx").map((source) => ({
          id: source.slice(prefix.length, -".mdx".length),
          source,
          group,
          dimensions: { locale },
        }))
      }),
    )
  },
  async extract(record, context) {
    const { text } = await context.read(record.source)
    const title = text.match(/^# (.+)$/m)?.[1]
    const description = text.match(/^description: (".*")$/m)?.[1]
    const { locale } = record.dimensions
    const group = groups[record.group]?.[locale]
    if (!title || !description || !group)
      throw new Error("Component references need a title, description and catalog group.")
    return {
      title,
      group,
      description: JSON.parse(description) as string,
      route:
        (locale === "en" ? "" : "/zh-CN") +
        "/framework/components/" +
        record.group +
        "/" +
        record.id +
        "/",
    }
  },
})

export default defineCollection({ from: references, sortBy: "title" })
