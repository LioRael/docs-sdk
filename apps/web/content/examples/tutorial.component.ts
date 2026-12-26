import { defineComponent } from "@docs-sdk-dev/core"
import { siteTutorial } from "./_shared/tutorial"

export default defineComponent({
  name: "SiteTutorial",
  props: { locale: { type: "string", values: ["en", "zh-CN"], required: true } },
  markdown: ({ props }) => {
    const tutorial = siteTutorial(props.locale === "zh-CN" ? "zh-CN" : "en")
    return tutorial.steps
      .map((step, index) =>
        [
          "**" + (index + 1) + ". " + step.title + "**",
          "`" + step.file + "`",
          step.instruction,
          "````md\n" + step.solution + "````",
        ].join("\n\n"),
      )
      .join("\n\n")
  },
  web: "content/examples/_components/tutorial.tsx",
  preload: "intent",
  activation: "visible",
})
