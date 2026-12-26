import type { ContextController } from "@docs-sdk-dev/core/context"
import { docsSdkGuides } from "@docs-sdk-dev/cli/project-guide"
import { ProjectGuidePicker, type ProjectGuideDraft } from "@docs-sdk-dev/solid/project-guide"
import "@docs-sdk-dev/web/project-guide.css"

// Context can replace the article, including this island. Keep the filtered choices only
// across that replacement. Discard them on navigation, including soft navigation.
let pending: { path: string; draft: ProjectGuideDraft } | undefined

export default function ProjectGuide(props: {
  locale: "en" | "zh-CN"
  docsContext?: ContextController
}) {
  const zh = props.locale === "zh-CN"
  const path = location.pathname
  const initial = pending?.path === path ? pending.draft : undefined
  pending = undefined
  return (
    <ProjectGuidePicker
      locale={props.locale}
      initial={initial}
      onDispose={(draft) => {
        pending = { path, draft }
        queueMicrotask(() => {
          if (pending?.draft === draft && location.pathname !== path) pending = undefined
        })
      }}
      guides={docsSdkGuides(props.locale)}
      apply={({ guide, context }) => {
        const controller = props.docsContext
        if (!controller || !guide || !["next", "react", "solid"].includes(guide.id)) return
        return () =>
          controller.batch(() => {
            controller.set("framework", context.framework!)
            if (context.framework === "react")
              controller.set("integration", context.integration ?? "react")
            if (context.packageManager) controller.set("packageManager", context.packageManager)
          })
      }}
      hosts={[
        {
          label: "Next.js · App Router",
          context: { framework: "react", integration: "next", router: "app" },
        },
        {
          label: "Next.js · Pages Router",
          context: { framework: "react", integration: "next", router: "pages" },
        },
        { label: "React", context: { framework: "react", integration: "react" } },
        { label: "Solid", context: { framework: "solid" } },
        { label: "Astro", context: { framework: "astro" } },
        { label: "Vue", context: { framework: "vue" } },
        { label: "Svelte", context: { framework: "svelte" } },
      ]}
      upgrade={zh ? "/zh-CN/sdk/upgrade-guide/" : "/sdk/upgrade-guide/"}
      verify={
        zh
          ? "在项目中运行 docs connect --adapt，检查本地安装的版本。"
          : "Run docs connect --adapt in the project to check installed versions."
      }
    />
  )
}
