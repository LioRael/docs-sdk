import { defineTemplate, type Template } from "@docs-sdk-dev/core/authoring"
import { content } from "@docs-sdk-dev/core/content"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
import { defineSource, designSystemDocs, type DesignSystemData } from "@docs-sdk-dev/core/sources"
import { resolveTheme } from "@docs-sdk-dev/core/theme"
import { brand } from "../../site/brand.js"

const theme = resolveTheme(brand)
const groups = {
  colors: ["Colors", "颜色"],
  typography: ["Typography", "排版"],
  layout: ["Layout", "布局"],
  spacing: ["Spacing", "间距"],
  shape: ["Shape", "形状"],
  code: ["Code", "代码"],
  motion: ["Motion", "动效"],
} satisfies Record<keyof typeof theme.light, [string, string]>

function token(name: string, value: string) {
  if (name === "body" || name === "heading" || name === "code")
    return {
      $type: "fontFamily",
      $value: value.split(",").map((font) => font.trim().replaceAll('"', "")),
    }
  if (name === "labelWeight" || name === "bodyLineHeight")
    return { $type: name === "labelWeight" ? "fontWeight" : "number", $value: Number(value) }
  const type = /^(#|Highlight)/.test(value)
    ? "color"
    : name.endsWith("Size")
      ? "fontSize"
      : name.endsWith("Radius")
        ? "radius"
        : /(?:px|em)$/.test(value)
          ? "dimension"
          : "string"
  return { $type: type, $value: value }
}

function values(mode: "light" | "dark") {
  return Object.fromEntries(
    Object.entries(theme[mode]).map(([group, fields]) => [
      group,
      Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, token(name, value)])),
    ]),
  )
}

type Row = DesignSystemData["tokens"][number]
const cell = (row: Row) => {
  const value = row.css ?? String(row.resolved)
  return [
    ...(row.sample ? [content.image(row.sample, row.path), " "] : []),
    value.length > 20 ? value : content.inlineCode(value),
  ]
}

const catalog = designSystemDocs({
  scope: "site/tokens",
  include: ["site/brand.ts"],
  adapter: () => ({ light: values("light"), dark: values("dark") }),
  template: defineTemplate<DesignSystemData>({
    id: "brand",
    source: "content/extensions/brand-tokens.extension.ts",
    sections: [
      {
        id: "downloads",
        build({ data, context }) {
          const zh = context?.locale === "zh-CN"
          return content.group([
            content.paragraph(
              zh
                ? "此表列出本站实际使用的主题值。要在自己的站点中覆盖某一项，请在 site.theme.tokens 下设置对应字段。"
                : "These values come from this site's theme. To override a value on your site, set its field under site.theme.tokens.",
            ),
            content.paragraph([
              content.link(data.json, zh ? "下载全部令牌 (JSON)" : "Download all tokens (JSON)"),
              ...(data.css
                ? [
                    " · ",
                    content.link(
                      data.css,
                      zh ? "下载支持的属性 (CSS)" : "Download supported properties (CSS)",
                    ),
                  ]
                : []),
              " · ",
              content.inlineCode(data.tokens[0]!.source),
            ]),
          ])
        },
      },
      ...Object.entries(groups).map<Template<DesignSystemData>["sections"][number]>(
        ([group, labels]) => ({
          id: "tokens-" + group,
          build({ data, context }) {
            const zh = context?.locale === "zh-CN"
            const tokens = data.tokens.filter(
              (row) => row.group === "light." + group || row.group === "dark." + group,
            )
            const byPath = new Map(tokens.map((row) => [row.path, row]))
            const pairs = tokens
              .filter((row) => row.group.startsWith("light."))
              .map((light) => {
                const path = light.path.slice("light.".length)
                return { path, light, dark: byPath.get("dark." + path)! }
              })
            const varies = pairs.some(
              ({ light, dark }) =>
                light.css !== dark.css || String(light.resolved) !== String(dark.resolved),
            )
            const columns = varies
              ? zh
                ? ["浅色", "深色"]
                : ["Light", "Dark"]
              : [zh ? "两种外观" : "Both modes"]
            return {
              ...content.group([
                content.heading(labels[zh ? 1 : 0]),
                content.table({
                  columns: [content.inlineCode(group), ...columns],
                  rows: pairs.map(({ path, light, dark }) => [
                    content.inlineCode(path.slice(group.length + 1)),
                    cell(light),
                    ...(varies ? [cell(dark)] : []),
                  ]),
                }),
              ]),
              derivedFrom: tokens.map((row) => row.id),
              evidence: "extracted" as const,
            }
          },
        }),
      ),
    ],
  }),
})

export default defineExtension({
  id: "site/brand-tokens",
  version: "1.0.0",
  collections: [
    {
      ...catalog,
      from: defineSource<DesignSystemData>({
        async load(context) {
          const { records } = await catalog.from.load(context)
          const [{ assets, entities, ...record }] = records
          return {
            records: [
              {
                ...record,
                assets,
                entities,
                dimensions: { locale: "en" },
                title: "Site design tokens",
              },
              { ...record, dimensions: { locale: "zh-CN" }, title: "本站设计令牌" },
            ],
          }
        },
      }),
    },
  ],
})
