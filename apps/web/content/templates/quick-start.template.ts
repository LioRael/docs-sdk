import { defineTemplate, markdown, value } from "@docs-sdk-dev/core"
import { content } from "@docs-sdk-dev/core/content"
import { defineContextKey } from "@docs-sdk-dev/core/context"

const goals = {
  Site: "Publish a static documentation site with one real guide. Build it and verify its route and Markdown output.",
  Framework: "Render one documentation page at request time using Solid SSR. Read the built publication in the host application's route and render the guide in its layout. Fetch the route and verify the response HTML contains the guide text before any browser JavaScript runs. Run the host's type check.",
  SDK: "Read one section of a published document from a small program. Verify its content and how a missing section is reported.",
}
const goal = defineContextKey({ id: "goal", values: Object.keys(goals), default: "Site", writable: true })
const project = defineContextKey({ id: "project", values: ["New project", "Existing project"], default: "New project", writable: true })

export const promptContext = {
  keys: [goal, project],
  grants: { Tabs: { read: [goal.id, project.id], write: [goal.id, project.id] } },
}

function prompt(layer: keyof typeof goals, existing: boolean) {
  return [
    goals[layer],
    existing
      ? "Inspect this repository, its package manager, installed versions and existing docs. Preserve its working routes, scripts and AGENTS.md."
      : "Use a new directory. Check the available release and install only what this task requires.",
    layer === "Site" && !existing ? "Start with npm create docs-sdk@0.3.0 handbook (Node 22.12+), then use the generated project's scripts." : "",
    "Before installing, consult https://github.com/LioRael/docs-sdk/tree/main/skills/docs-sdk if needed. Once installed, read the matching CLI's docs/index.md and skills/docs-sdk/SKILL.md when available.",
    "Use public APIs from the installed version. Run the relevant checks and report the result, the files changed and how to try it.",
  ].filter(Boolean).join("\n\n")
}

export default defineTemplate({
  id: "agent-task", source: "content/templates/quick-start.template.ts", sections: [
    { id: "body", build: () => markdown("") },
    { id: "goal", title: "What are you building?", build: () => content.tabs({
      bind: value.bind(value.context(goal)),
      items: () => Object.entries(goals).map(([label, summary]) => ({ value: label, label, content: content.paragraph(summary.split(". ")[0] + ".") })),
    }) },
    { id: "task", title: "Copy the task", build: () => content.tabs({
      bind: value.bind(value.context(project)),
      items: ({ context }) => context.options(project).map(label => ({
        value: label, label, content: content.code(prompt(context.get(goal) as keyof typeof goals, label === "Existing project"), "text"),
      })),
    }) },
    { id: "manual", title: "Set up manually", build: () => markdown("Follow [Installation](/get-started/installation/) for the commands and workspace layout. For request-time SSR, follow [Embed documentation in a Solid application](/framework/rendering/#render-a-guide-on-the-server).") },
  ],
})
