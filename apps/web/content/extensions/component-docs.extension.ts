import { componentDocs } from "@docs-sdk-dev/typescript/component-docs"

// The declaration supplies the reference. The registered example supplies both implementations.
export default componentDocs({
  scope: "framework/components/examples",
  entry: "content/examples/_playgrounds/framework-variant-playground.solid.tsx",
  catalog: false,
  overrides: {
    PreviewLabel: { example: { ref: "framework-variant-playground" } },
  },
  editions: [
    {
      dimensions: { locale: "en" },
      overrides: {
        PreviewLabel: {
          description:
            "Change the link label in this manual’s variant playground. The table comes from the Solid example’s public props.",
          sections: { usage: { omit: true } },
        },
      },
    },
    {
      dimensions: { locale: "zh-CN" },
      overrides: {
        PreviewLabel: {
          description: "修改本手册框架切换示例中的链接文字。下表来自 Solid 示例的公开属性。",
          sections: { usage: { omit: true }, props: { title: "属性" }, source: { title: "来源" } },
        },
      },
    },
  ],
})
