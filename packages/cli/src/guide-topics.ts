/** The installed guide routes by job, not by package or registry order. */
export const guideTopics = {
  content: {
    title: "Author or move a page",
    route: "/site/authoring/",
    path: [
      "For a normal page, edit the owning Markdown or MDX. Use nearby pages and _meta for conventions; do not add a plugin.",
      "Preview a stable-identity edit with docs new, docs move or docs rename. Inspect the plan before applying it.",
      "Run docs check --changed. For a route move, use docs move --redirect when the old public URL must work.",
    ],
    operations: [
      "content.scaffold.preview",
      "content.refactor.preview",
      "docs.impact",
      "contracts.check",
    ],
  },
  composition: {
    title: "Reuse, generate or import content",
    route: "/site/composition/",
    path: [
      "Use Include for reusing part of a document, a Template for rendering repeated structured inputs, and a View for mapping collections to pages.",
      "Use Reference for source-backed facts, Value for inline data, and a Source only when fetching or importing inputs.",
      "Inspect a Template before generating or applying outputs. Use a local Extension when the integration needs reusable registration.",
    ],
    operations: ["template.inspect", "template.inputs", "template.preview", "sources.inspect"],
  },
  context: {
    title: "Resolve editions, variants or reader preferences",
    route: "/site/editions/",
    path: [
      "A Dimension selects a real edition or view variant; a reading preference changes the rendering choice. Keep both explicit instead of duplicating pages.",
      "Inspect the logical document, then query inside that context. A shared Site URL can carry locale, framework and preferences.",
      "Do not confuse a content fallback with an exact match. Read the reported available values, effective context and reasons.",
    ],
    operations: [
      "docs.context",
      "docs.context.available-values",
      "docs.context.validate",
      "docs.derivations",
    ],
  },
  components: {
    title: "Render live examples or customize document UI",
    route: "/framework/hosts/",
    path: [
      "Use docs connect --adapt to check the installed host, router and package versions before importing a renderer. Resolve conflicts before installing.",
      "Use real framework variants for live previews; use a Theme for appearance/layout and an Extension for reusable behavior.",
      "Use document presentation fields for related links, outline placement and page actions; don't fork a theme for one page.",
    ],
    operations: ["docs.connect", "docs.context", "docs.explain", "guides.verify"],
  },
  agent: {
    title: "Answer with sources or read installed documentation",
    route: "/agent/documentation/",
    path: [
      "Known page or nearby project source? Read its Markdown directly. Do not set up tools for an ordinary lookup.",
      "Need discovery in a specific edition? Pass the target context to docs context QUERY [context-json] --compact --limit 1 or the agent-topic MCP docs_context. Stop if the excerpt is enough. Widen only when needed.",
      "If the agent-topic excerpt is incomplete, pass { citation: results[i].citation } unchanged to docs_read. Use docs context --package <name> --export <name> --from <dir> only for installed documentation exports.",
    ],
    operations: ["docs.context", "docs.read"],
  },
  verification: {
    title: "Check, diagnose or review changes",
    route: "/agent/validation/",
    path: [
      "Start with docs check --changed and docs error CODE. Use docs explain TARGET when a generated page needs source attribution.",
      "Use docs review against a verified baseline for public contract and API changes; use docs eval for retrieval and citation checks.",
      "Only run example or tutorial code where you have permission. Its result is separate from lint and build success.",
    ],
    operations: ["contracts.check", "docs.error", "docs.review", "docs.eval"],
  },
  autopilot: {
    title: "Review documentation after a code change",
    route: "/agent/autopilot/",
    path: [
      "Inspect docs.autopilot.json and review the enrolled sources. Use docs autopilot history or docs autopilot show <review> for existing reviews.",
      "Run docs autopilot run --since <git-ref> to save a checked proposal. Only use --agent or --allow-execute with permission for that provider or command.",
      "Read the diff, evidence and checks. Use docs studio to review in the DevTools panel on your site. Apply only the approved ready review, then build separately. Replan when inputs change.",
    ],
    operations: [
      "autopilot.history",
      "autopilot.show",
      "autopilot.references",
      "autopilot.acknowledge",
      "autopilot.init",
      "autopilot.run",
      "autopilot.apply",
      "autopilot.revert",
    ],
  },
  delivery: {
    title: "Build, verify or deploy a publication",
    route: "/site/deploy/",
    path: [
      "Use docs build to publish a local artifact; use an isolated build for a candidate that must not replace active output.",
      "Verify the artifact and pin its inventory when needed. A verified build is not a deployed release.",
      "Run deploy preparation or verification only for the selected target. Do not treat a local publish as approval for external deployment.",
    ],
    operations: ["docs.build", "docs.build.isolated", "docs.verify", "docs.deploy.verify"],
  },
} as const

export const guideTopicNames = Object.keys(guideTopics).join(", ")

export function getGuideTopic(topic: string) {
  if (!Object.hasOwn(guideTopics, topic))
    throw new Error(`Unknown Docs SDK guide topic "${topic}". Choose: ${guideTopicNames}.`)
  return guideTopics[topic as keyof typeof guideTopics]
}

export function topicGuide(topic: string) {
  const { title, route, path, operations } = getGuideTopic(topic)
  return [
    `# Docs SDK: ${title}`,
    "",
    ...path.map((line, index) => `${index + 1}. ${line}`),
    "",
    "Installed contracts: " +
      operations.map((id) => "`docs guide --operation " + id + "`").join(", ") +
      ".",
    `Manual: https://docs-sdk.dev${route} (check installed versions before using newer syntax).`,
    "",
  ].join("\n")
}
