import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import { schema } from "@docs-sdk-dev/core"
import { content } from "@docs-sdk-dev/core/content"
import {
  framework,
  frameworkValues,
  integration,
  goal,
  goals,
  project,
  sdkGoal,
  siteGoal,
} from "../../contexts/framework.context.ts"

const task = schema.object({
  title: schema.string(),
  summary: schema.optional(schema.string()),
  scaffold: schema.optional(schema.string()),
  install: schema.string(),
  run: schema.string(),
  verify: schema.string(),
})
const productCopy = schema.object({
  site: schema.string(),
  framework: schema.string(),
  sdk: schema.string(),
})
const dataSchema = schema.object({
  product: schema.optional(schema.enum(["site", "framework", "sdk"])),
  tasks: schema.object({
    "site-static": task,
    "site-ssr": task,
    "sdk-read": task,
    "sdk-publish": task,
  }),
  hosts: schema.object({ solid: task, react: task, next: task, one: task }),
  newProjects: productCopy,
  guidance: productCopy,
  manual: productCopy,
  goals: schema.object({
    "site-static": schema.string(),
    "site-ssr": schema.string(),
    framework: schema.string(),
    "sdk-read": schema.string(),
    "sdk-publish": schema.string(),
  }),
  goalTitle: schema.string(),
  taskTitle: schema.string(),
  manualTitle: schema.string(),
  setup: schema.string(),
  useHostSelector: schema.string(),
  shortcutPrefix: schema.string(),
  shortcutLink: schema.string(),
  shortcutLabel: schema.string(),
  shortcutSuffix: schema.string(),
  newProject: schema.string(),
  existingProject: schema.string(),
  inspect: schema.string(),
  integrateSite: schema.string(),
  skill: schema.string(),
  agents: schema.string(),
})
type Copy = import("@docs-sdk-dev/core").SchemaOutput<typeof dataSchema>
type Goal = (typeof goals)[keyof typeof goals][number]
type Host = (typeof frameworkValues)[number] | "next" | "one"

function interpolate(text: string, fields: Record<string, string>) {
  return text.replace(/\{(skill|guidance)\}/g, (token, name: string) => fields[name] ?? token)
}

function prompt(copy: Copy, selected: Goal, host: Host, existing: boolean) {
  const product =
    selected === "framework" ? "framework" : selected.startsWith("site-") ? "site" : "sdk"
  const task = selected === "framework" ? copy.hosts[host] : copy.tasks[selected]
  const name = product === "site" ? "product-docs" : `docs-${product}`
  const setup = existing ? copy.inspect : copy.newProjects[product]
  const extraSetup = existing ? (product === "site" ? copy.integrateSite : "") : task.scaffold

  return [
    task.title,
    "",
    ...[
      [setup, extraSetup, copy.setup, task.install].filter(Boolean).join(" "),
      interpolate(copy.skill, { skill: name }),
      interpolate(copy.agents, { skill: name, guidance: copy.guidance[product] }),
      task.run,
      task.verify,
    ].map((step, index) => `${index + 1}. ${step}`),
  ].join("\n")
}

export default defineTemplate<Copy>({
  id: "agent-task",
  schema: dataSchema,
  sections: {
    goal: {
      title: ({ data }) => data.goalTitle,
      content: ({ data: copy }) => {
        const product = copy.product
        if (product === "framework") return copy.useHostSelector
        const binding = product === "site" ? siteGoal : product === "sdk" ? sdkGoal : goal
        return content.tabs({
          bind: binding,
          items: ({ context }) =>
            context.options(binding).map((value) => ({
              value,
              label: copy.goals[value],
              content:
                value === "framework"
                  ? content.paragraph([
                      copy.shortcutPrefix,
                      content.link(copy.shortcutLink, copy.shortcutLabel),
                      copy.shortcutSuffix,
                    ])
                  : content.paragraph(copy.tasks[value].summary ?? ""),
            })),
        })
      },
    },
    task: {
      title: ({ data }) => data.taskTitle,
      content: ({ data: copy }) =>
        content.tabs({
          bind: project,
          items: ({ context }) =>
            context.options(project).map((value) => {
              const existing = value === "Existing project"
              const product = copy.product
              const task =
                product === "framework"
                  ? "framework"
                  : product === "site"
                    ? context.get(siteGoal)
                    : product === "sdk"
                      ? context.get(sdkGoal)
                      : context.get(goal)
              const renderer =
                task === "framework" && product === "framework"
                  ? context.get(framework)
                  : framework.default
              const selected = context.get(integration)
              const host =
                renderer === "react" && (selected === "next" || selected === "one")
                  ? selected
                  : renderer
              return {
                value,
                label: existing ? copy.existingProject : copy.newProject,
                content: content.code(prompt(copy, task, host, existing), "text"),
              }
            }),
        }),
    },
    manual: {
      title: ({ data }) => data.manualTitle,
      content: ({ data: copy }) =>
        copy.product ? copy.manual[copy.product] : Object.values(copy.manual).join("\n\n"),
    },
  },
})
