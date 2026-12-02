import { defineCollection, defineSource, defineTemplate } from "@docs-sdk-dev/core/authoring"

type Article = { id: string; title: string; body: string; published: boolean }

const articles = defineSource({
  id: "articles",
  async discover({ read }) {
    const source = "sources/articles/snapshot.json"
    const rows: Article[] = JSON.parse((await read(source)).text)
    return rows.filter(row => row.published).map(row => ({ ...row, source }))
  },
  extract(row) { return { title: row.title, body: row.body } },
})
const template = defineTemplate<{ title: string; body: string }>({
  id: "article", source: "docs.config.ts", sections: { body: ({ data }) => ({ markdown: data.body }) },
})
export default { collections: [defineCollection({ id: "articles", from: articles, template })] }
