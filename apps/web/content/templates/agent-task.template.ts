import { defineTemplate } from "@docs-sdk-dev/core"
import { content } from "@docs-sdk-dev/core/content"
import { goal, goalChoices, project } from "../contexts/quick-start.context.ts"

const goals = {
  Site: {
    label: "Site (static)",
    summary: "Publish a documentation website to a static host.",
    task: "Publish a static documentation site with one real guide. Build it and verify its route and Markdown output.",
  },
  "Site SSR": {
    label: "Site (SSR)",
    summary: "Run the documentation website on a Node server.",
    task: "Serve one real guide using Docs Site's built-in request-time SSR. Check docs --help for SSR support, then run docs build --ssr and docs start. Fetch the guide with curl. Verify the response HTML includes its heading and body.",
  },
  Framework: {
    label: "Framework",
    summary: "Render published documentation in a route your application owns.",
    task: "Render a real documentation page using the host application's native adapter. Read Choose a Web host, select Solid, React or Next.js, and render the compiled guide inside the application's own route and layout. Fetch the route and verify the guide text is in the server response. Run the host type check and production build.",
  },
  SDK: {
    label: "SDK",
    summary: "Read published documentation from a program.",
    task: "Read one section of a published document from a small program. Verify its content and how a missing section is reported.",
  },
}
function prompt(layer: typeof goal.default, existing: boolean) {
  return [
    goals[layer].task,
    existing
      ? "Inspect this repository, its package manager, installed versions and existing docs. Preserve its working routes, scripts and AGENTS.md."
      : "Use a new directory. Check the available release and install only what this task requires.",
    "Start with the official docs-sdk Skill from the matching npm CLI package. Read node_modules/@docs-sdk-dev/cli/skills/docs-sdk/SKILL.md and follow the relevant reference. If the CLI is not installed, inspect the matching @docs-sdk-dev/cli npm tarball in a temporary directory. If that release has no Skill, use its bundled docs, README and public types.",
    layer === "Site" && !existing
      ? "Scaffold with npm create docs-sdk@latest handbook, then run the generated project scripts."
      : "",
    "Use public APIs from that version. Report the checks you ran, the files changed and how to try the result.",
  ]
    .filter(Boolean)
    .join("\n\n")
}

export default defineTemplate({
  sections: {
    goal: {
      title: "What are you building?",
      content: content.tabs({
        bind: goal,
        items: goalChoices.map((value) => ({
          value,
          label: goals[value].label,
          content: content.paragraph(goals[value].summary),
        })),
      }),
    },
    task: {
      title: "Copy the task",
      content: content.tabs({
        bind: project,
        items: ({ context }) =>
          context.options(project).map((label) => ({
            value: label,
            label,
            content: content.code(prompt(context.get(goal), label === "Existing project"), "text"),
          })),
      }),
    },
    manual: {
      title: "Set up manually",
      content:
        "Follow [Installation](/get-started/installation/) for setup, [Deploy a site](/site/deploy/) for static hosting or Site SSR, or [Render a guide on the server](/framework/rendering/#render-a-guide-on-the-server) for an application-owned route.",
    },
  },
})
