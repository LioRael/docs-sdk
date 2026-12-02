import { defineTemplate, markdown, value } from "@docs-sdk-dev/core"
import { content } from "@docs-sdk-dev/core/content"
import { defineContextKey } from "@docs-sdk-dev/core/context"

const goals = {
  Site: {
    label: "Site (static)",
    summary: "Publish a documentation website to a static host.",
    task: "Publish a static documentation site with one real guide. Build it and verify its route and Markdown output.",
  },
  "Site SSR": {
    label: "Site (SSR)",
    summary: "Run the documentation website on a Node server.",
    task: "Serve one real guide using Docs Site's built-in request-time SSR. Use a distribution whose CLI supports docs build --ssr and docs start. Build, start the server and fetch the guide with curl. Verify the response HTML includes its heading and body. The npm 0.3.0 CLI lacks Site SSR; if that is the available version, report the version gap before changing dependencies.",
  },
  Framework: {
    label: "Framework",
    summary: "Render published documentation in a route your application owns.",
    task: "Render one documentation page at request time using Solid SSR. Read the built publication in the host application's route and render the guide in its layout. Fetch the route and verify the response HTML contains the guide text before any browser JavaScript runs. Run the host's type check.",
  },
  SDK: {
    label: "SDK",
    summary: "Read published documentation from a program.",
    task: "Read one section of a published document from a small program. Verify its content and how a missing section is reported.",
  },
}
const goal = defineContextKey({ id: "goal", values: Object.keys(goals), default: "Site", writable: true })
const project = defineContextKey({ id: "project", values: ["New project", "Existing project"], default: "New project", writable: true })

export const promptContext = {
  keys: [goal, project],
  grants: { Tabs: { read: [goal.id, project.id], write: [goal.id, project.id] } },
}

function prompt(layer: keyof typeof goals, existing: boolean) {
  return [
    goals[layer].task,
    existing
      ? "Inspect this repository, its package manager, installed versions and existing docs. Preserve its working routes, scripts and AGENTS.md."
      : "Use a new directory. Check the available release and install only what this task requires.",
    "Start with the official docs-sdk Skill from the matching npm CLI package. Read node_modules/@docs-sdk-dev/cli/skills/docs-sdk/SKILL.md and follow the relevant reference. If the CLI is not installed, inspect the matching @docs-sdk-dev/cli npm tarball in a temporary directory. If that release has no Skill, use its bundled docs, README and public types.",
    layer === "Site" && !existing ? "For the published 0.3.0 starter, use npm create docs-sdk@0.3.0 handbook (Node 22.12+), then run its package scripts." : "",
    "Use public APIs from that version. Report the checks you ran, the files changed and how to try the result.",
  ].filter(Boolean).join("\n\n")
}

export default defineTemplate({
  id: "agent-task", source: "content/templates/quick-start.template.ts", sections: [
    { id: "body", build: () => markdown("") },
    { id: "goal", title: "What are you building?", build: () => content.tabs({
      bind: value.bind(value.context(goal)),
      items: () => Object.entries(goals).map(([value, goal]) => ({ value, label: goal.label, content: content.paragraph(goal.summary) })),
    }) },
    { id: "task", title: "Copy the task", build: () => content.tabs({
      bind: value.bind(value.context(project)),
      items: ({ context }) => context.options(project).map(label => ({
        value: label, label, content: content.code(prompt(context.get(goal) as keyof typeof goals, label === "Existing project"), "text"),
      })),
    }) },
    { id: "manual", title: "Set up manually", build: () => markdown("Follow [Installation](/get-started/installation/) for setup, [Deploy a site](/site/deploy/) for static hosting or Site SSR, or [Render a guide on the server](/framework/rendering/#render-a-guide-on-the-server) for an application-owned route.") },
  ],
})
