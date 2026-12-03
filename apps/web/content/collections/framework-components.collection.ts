import { defineCollection, defineSource } from "@docs-sdk-dev/core/authoring"

const directory = "content/pages/framework/components/"
const groups: Record<string, string> = {
  content: "Content",
  code: "Code",
  disclosure: "Disclosure",
  references: "References",
  navigation: "Navigation",
  reading: "Reading",
  examples: "Interactive examples",
  document: "Document experience",
}

const references = defineSource({
  discover(context) {
    return context.glob(directory + "*/*.mdx").map((source) => {
      const [group, file] = source.slice(directory.length).split("/")
      return { id: file!.replace(/\.mdx$/, ""), source, group: group! }
    })
  },
  async extract(record, context) {
    const { text } = await context.read(record.source)
    const title = text.match(/^# (.+)$/m)?.[1]
    const description = text.match(/^description: (".*")$/m)?.[1]
    const group = groups[record.group]
    if (!title || !description || !group)
      throw new Error("Component references need a title, description and catalog group.")
    return {
      title,
      group,
      description: JSON.parse(description) as string,
      route: "/framework/components/" + record.group + "/" + record.id + "/",
    }
  },
})

export default defineCollection({ from: references, sortBy: "title" })
