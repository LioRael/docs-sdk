import { defineCollection, defineTemplate } from "@docs-sdk-dev/core/authoring"
import { defineSource } from "@docs-sdk-dev/core/sources"

type Article = { id: string; title: string; body: string; published: boolean }

const articles = defineSource({
  id: "articles",
  async discover({ read }) {
    const source = "sources/articles/snapshot.json"
    const rows = JSON.parse((await read(source)).text) as Article[]
    return rows.filter((row) => row.published).map((row) => ({ ...row, source }))
  },
  extract(row) {
    return { title: row.title, body: row.body }
  },
})
const template = defineTemplate<{ title: string; body: string }>({
  id: "article",
  source: "content/collections/articles.collection.ts",
  sections: { body: ({ data }) => data.body },
})
export default defineCollection({ from: articles, template })
