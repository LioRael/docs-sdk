import { discoverPages, DocsError } from "@docs-sdk-dev/core"
import { localizedText, scopeLabel } from "@docs-sdk-dev/reader"
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { defineSource } from "@docs-sdk-dev/core/sources"

const pagesDirectory = "content/pages"
const scope = "framework/components"
const directory = pagesDirectory + "/" + scope + "/"
const examplesLabel = { en: "Interactive examples", "zh-CN": "交互示例" }

function groupFor(file: string) {
  return file
    .slice(directory.length)
    .split("/")
    .slice(0, -1)
    .find((part) => !part.startsWith("@"))
}

const references = defineSource({
  async discover(context) {
    const files = context
      .glob(directory + "**")
      .filter((source) => !!groupFor(source) && /(?:\.mdx|\/_meta\.json)$/.test(source))
    const { pages, titles } = discoverPages(
      await Promise.all(
        files.map(async (path) => ({ path, text: (await context.read(path)).text })),
      ),
      pagesDirectory,
      { generated: true },
    )

    return pages.map((page) => {
      const locale = page.dimensions?.locale ?? "en"
      const group = groupFor(page.file)!
      const folder = scope + "/" + group
      const label = group === "examples" ? examplesLabel : (titles[folder] ?? scopeLabel(folder))
      if (!page.description)
        throw new DocsError("DOCS_SOURCE_INVALID", "Component references need a description.", {
          source: page.file,
          field: "description",
        })
      const route = page.placementRoute ?? "/" + page.scope + "/" + (page.slug ?? page.id) + "/"
      return {
        id: page.id,
        source: page.file,
        dimensions: { ...page.dimensions, locale },
        ...(page.access && { access: page.access }),
        ...(page.inheritedAccess?.length && { inheritedAccess: page.inheritedAccess }),
        ...(page.editionAccess && { editionAccess: page.editionAccess }),
        ...(page.sectionAccess && { sectionAccess: page.sectionAccess }),
        item: {
          title: page.title,
          group: localizedText(label, locale, "en"),
          description: page.description,
          route: (locale === "en" ? "" : "/" + locale) + route,
        },
      }
    })
  },
  extract: ({ item }) => item,
})

export default defineCollection({ from: references, sortBy: "title" })
