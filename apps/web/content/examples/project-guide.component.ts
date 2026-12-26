import { defineComponent } from "@docs-sdk-dev/core"

export default defineComponent({
  name: "ProjectGuide",
  props: { locale: { type: "string", values: ["en", "zh-CN"], required: true } },
  markdown: ({ props }) =>
    props.locale === "zh-CN"
      ? "在应用目录中运行 `docs connect --adapt`，核对宿主版本并打开[匹配项目的指南](/zh-CN/sdk/project-context/)。"
      : "Run `docs connect --adapt` in your app to check host versions and [match a guide to your project](/sdk/project-context/).",
  web: "content/examples/_components/project-guide.tsx",
  preload: "intent",
  activation: "visible",
})
