import { parseArgs } from "node:util"
import type { OperationRequest } from "@docs-sdk-dev/core"

/**
 * The `docs` commands, each a short spelling of one operation request. The CLI parses them with `parseCommand`; its
 * usage line and the site's CLI reference are generated from this table, so neither can name a command that does
 * not exist. Every operation can also be run as `docs op <id> '<input-json>'`.
 */
export interface Command {
  name: string
  arguments: string
  operation: string
}
type CommandBinding = Command & {
  action: string
  decode(args: readonly string[]): OperationRequest
}

function bind(
  name: string,
  args: string,
  operation: string,
  decode: (tokens: readonly string[]) => Omit<OperationRequest, "operation">,
  action = "",
): CommandBinding {
  return {
    name,
    arguments: args,
    operation,
    action,
    decode: (tokens) => ({ operation, ...decode(tokens) }),
  }
}

function jsonCommand(name: string, operation: string, action = ""): CommandBinding {
  const args = action ? action + " <request-json>" : "<request-json>"
  return bind(
    name,
    args,
    operation,
    (tokens) => {
      const position = action ? 1 : 0
      if (tokens.length !== position + 1) throw new Error(`Expected ${name} ${args}.`)
      return { input: JSON.parse(tokens[position]!) as unknown }
    },
    action,
  )
}

const commandDefinitions: readonly (Command | CommandBinding)[] = [
  {
    name: "explain",
    arguments: "<target> [--expected-snapshot <sha256>]",
    operation: "docs.explain",
  },
  {
    name: "new",
    arguments: "<path> [--title <title>] [--kind markdown|mdx|json]",
    operation: "content.new.preview",
  },
  {
    name: "new",
    arguments: "<path> [--title <title>] [--kind markdown|mdx|json] --apply <review>",
    operation: "content.new.apply",
  },
  { name: "fix", arguments: "[file]", operation: "content.fix.preview" },
  { name: "fix", arguments: "[file] --apply <review>", operation: "content.fix.apply" },
  bind("skills", "[extension[#instance] [--read]]", "extension.skills", (args) => {
    const { positional, input } = workflowArgs(args, {}, { read: "read" })
    if (positional.length > 1 || (input.read && !positional.length))
      throw new Error("Expected skills [extension [--read]].")
    return {
      input: { ...input, ...(positional.length && { extension: positional[0] }) },
    }
  }),
  bind("typegen", "--project", "docs.project-types", (args) => {
    if (args.length !== 1 || args[0] !== "--project") throw new Error("Expected typegen --project.")
    return {}
  }),
  {
    name: "move",
    arguments: "<document> <destination> [--redirect]",
    operation: "content.refactor.preview",
  },
  {
    name: "move",
    arguments: "<document> <destination> [--redirect] --apply <review>",
    operation: "content.refactor.apply",
  },
  { name: "rename", arguments: "undo <review>", operation: "content.refactor.revert" },
  {
    name: "upgrade",
    arguments: "extension <name> --package <package> [--apply <review>]",
    operation: "registry.preview",
  },
  {
    name: "rename",
    arguments: "document|resource|context|dimension <from> <to> [--dimension <axis>] [--redirect]",
    operation: "content.refactor.preview",
  },
  {
    name: "rename",
    arguments:
      "document|resource|context|dimension <from> <to> [--dimension <axis>] [--redirect] --apply <review>",
    operation: "content.refactor.apply",
  },
  { name: "add", arguments: "[--package <name> | --registry <file>]", operation: "registry.list" },
  {
    name: "add",
    arguments: "<name> [--package <name> | --registry <file>] [--mode copy|package]",
    operation: "registry.preview",
  },
  {
    name: "add",
    arguments:
      "<name> [--package <name> | --registry <file>] [--mode copy|package] --apply <review>",
    operation: "registry.apply",
  },

  { name: "audit", arguments: "[--site]", operation: "docs.audit" },
  jsonCommand("resources", "resources.plan", "plan"),
  jsonCommand("resources", "resources.coverage", "coverage"),
  jsonCommand("resources", "resources.variants", "variants"),
  jsonCommand("resources", "resources.validate", "validate"),
  jsonCommand("resources", "resources.materialize", "materialize"),
  { name: "context", arguments: "--validate <request-json>", operation: "docs.context.validate" },
  {
    name: "context",
    arguments: "--available-values <request-json>",
    operation: "docs.context.available-values",
  },
  jsonCommand("scaffold", "content.scaffold.preview", "preview"),
  jsonCommand("scaffold", "content.scaffold.apply", "apply"),
  {
    name: "eject",
    arguments: "<resource> [--package <name> | --registry <file>]",
    operation: "registry.source.preview",
  },
  {
    name: "eject",
    arguments: "<resource> [--package <name> | --registry <file>] --apply <review>",
    operation: "registry.source.apply",
  },
  bind("doctor", "", "docs.doctor", (args) => {
    if (args.length) throw new Error("Expected docs doctor.")
    return {}
  }),
  {
    name: "registry",
    arguments: "list (--package <name>|--registry <file>)",
    operation: "registry.list",
  },
  {
    name: "registry",
    arguments: "preview <name> (--package <name>|--registry <file>) [--mode copy|package]",
    operation: "registry.preview",
  },
  {
    name: "registry",
    arguments:
      "apply <name> (--package <name>|--registry <file>) [--mode copy|package] --review <sha256>",
    operation: "registry.apply",
  },
  bind("templates", "[package]", "template.registry.list", (args) => {
    if (args.length > 1) throw new Error("Expected templates [package].")
    return {
      input: { package: args[0] ?? "@docs-sdk-dev/core" },
    }
  }),
  {
    name: "add",
    arguments: "template <name|package/name> [copy|package]",
    operation: "template.registry.preview",
  },
  {
    name: "add",
    arguments: "template <name|package/name> [copy|package] --apply <review>",
    operation: "template.registry.apply",
  },
  { name: "sources", arguments: "inspect", operation: "sources.inspect" },
  { name: "sources", arguments: "sync <name>", operation: "sources.sync" },
  { name: "sources", arguments: "restore <name>", operation: "sources.restore" },
  {
    name: "module",
    arguments: "publish [--expected-snapshot <sha256>]",
    operation: "module.publish",
  },
  {
    name: "build",
    arguments: "[--ssr] [--profile] [--expected-snapshot <sha256>]",
    operation: "docs.build",
  },
  {
    name: "deploy",
    arguments: "<static|node|vercel|cloudflare> [--hybrid] [--revision <build-sha256>]",
    operation: "docs.deploy.prepare",
  },
  {
    name: "deploy",
    arguments: "verify <static|node|vercel|cloudflare> [--hybrid] [--revision <build-sha256>]",
    operation: "docs.deploy.verify",
  },
  {
    name: "build",
    arguments: "--isolated [--profile] [--expected-snapshot <sha256>]",
    operation: "docs.build.isolated",
  },
  bind(
    "prepare-web",
    "[--expected-snapshot <sha256>] [--private-output <path>]",
    "docs.prepare-web",
    (args) => {
      const input: { expectedSnapshot?: string; privateOutput?: string } = {}
      const fields = {
        "--expected-snapshot": "expectedSnapshot",
        "--private-output": "privateOutput",
      } as const
      for (let i = 0; i < args.length; i += 2) {
        const flag = args[i]!
        const field = Object.hasOwn(fields, flag) && fields[flag as keyof typeof fields]
        const value = args[i + 1]
        if (!field || !value || value.startsWith("--") || input[field] !== undefined)
          throw new Error(
            "Expected docs prepare-web [--expected-snapshot <sha256>] [--private-output <path>].",
          )
        input[field] = value
      }
      return { ...(args.length && { input }) }
    },
  ),
  bind(
    "diff",
    "<baseline-dir> [--baseline-pin <sha256>] [--current-pin <sha256>]",
    "docs.diff",
    (args) => {
      const baseline = args.indexOf("--baseline-pin"),
        current = args.indexOf("--current-pin")
      return {
        input: {
          against: args[0] ?? "",
          ...(baseline >= 0 && { baselinePin: args[baseline + 1] ?? "" }),
          ...(current >= 0 && { currentPin: args[current + 1] ?? "" }),
        },
      }
    },
  ),
  jsonCommand("diff-page", "docs.diff.page"),
  bind("history", "[<request-json>]", "docs.history", (args) => {
    return {
      ...(args[0] && !args[0].startsWith("--") && { input: json(args[0], {}) }),
    }
  }),
  bind("rollback", "<revision> <expected-current>", "docs.rollback", (args) => {
    return {
      input: { revision: args[0] ?? "", expectedCurrent: args[1] ?? "" },
    }
  }),
  bind("verify", "[--revision <sha256>] [--against <dist-dir>]", "docs.verify", (args) => {
    const revision = args.indexOf("--revision"),
      against = args.indexOf("--against")
    return {
      input: {
        ...(revision < 0 ? {} : { expectedRevision: args[revision + 1] ?? "" }),
        ...(against < 0 ? {} : { against: args[against + 1] ?? "" }),
      },
    }
  }),
  {
    name: "diagnostics",
    arguments: "[--expected-snapshot <sha256>]",
    operation: "docs.diagnostics",
  },
  { name: "validate", arguments: "[--expected-snapshot <sha256>]", operation: "docs.validate" },
  jsonCommand("content-replace", "content.replace"),
  jsonCommand("content-upgrade", "content.upgrade.preview", "preview"),
  jsonCommand("content-upgrade", "content.upgrade.apply", "apply"),
  jsonCommand("block", "block.inspect", "inspect"),
  jsonCommand("block", "block.read", "read"),
  jsonCommand("block", "block.preview", "preview"),
  jsonCommand("block", "block.apply", "apply"),
  jsonCommand("fragment", "fragment.preview", "preview"),
  jsonCommand("fragment", "fragment.apply", "apply"),
  jsonCommand("nav", "navigation.preview", "preview"),
  jsonCommand("nav", "navigation.apply", "apply"),
  jsonCommand("mdx-apply", "content.mdx.apply"),
  jsonCommand("mdx-inspect", "content.mdx.inspect"),
  bind("mdx", "<file> [<edit-json> <expected-revision>]", "content.mdx.preview", (args) => {
    return {
      input: {
        file: args[0] ?? "",
        ...(args[1] &&
          !args[1].startsWith("--") && {
            edit: json(args[1], null),
            expectedRevision: args[2] ?? "",
          }),
      },
    }
  }),
  {
    name: "template",
    arguments: "inspect <binding> [--expected-snapshot <sha256>]",
    operation: "template.inspect",
  },
  jsonCommand("inspect-page", "template.inspect.page"),
  jsonCommand("plan", "template.plan"),
  jsonCommand("plan-read", "template.read"),
  {
    name: "plan-artifacts",
    arguments: "<planId> [offset] [limit]",
    operation: "template.artifacts",
  },
  { name: "plan-inputs", arguments: "<planId> [offset] [limit]", operation: "template.inputs" },
  {
    name: "template-preview",
    arguments: "<planId> [offset] [limit]",
    operation: "template.preview",
  },
  bind("apply", "<planId>", "template.apply", (args) => {
    return { input: { planId: args[0] ?? "" } }
  }),
  bind("read", "<identity-json> [section] [heading] [--context <json>]", "docs.read", (args) => {
    const {
      positional: [identity, section, heading, ...rest],
      input,
    } = workflowArgs(args, { context: "context" })
    if (rest.length)
      throw new Error("Expected read <identity-json> [section] [heading] [--context <json>].")
    return {
      input: {
        identity: json(identity, null),
        ...(section && { section }),
        ...(heading && { heading }),
        ...(input.context && { context: json(input.context as string, null) }),
      },
    }
  }),
  bind("projection-catalog", "<inventory-sha256>", "docs.projection.catalog", (args) => {
    return {
      input: { expectedInventoryRevision: args[0] ?? "" },
    }
  }),
  jsonCommand("projections", "docs.projections"),
  jsonCommand("read-chunk", "docs.read.chunk"),
  bind("entities", "[options-json]", "semantic.entities", (args) => {
    return { input: json(args[0], {}) }
  }),
  bind("entity", "<id> [context-json] [--no-relations]", "semantic.entity", (args) => {
    return {
      input: {
        id: args[0] ?? "",
        context: json(
          args.slice(1).find((arg) => arg !== "--no-relations"),
          {},
        ),
        ...(args.includes("--no-relations", 1) && { includeRelations: false }),
      },
    }
  }),
  bind("relations", "<id> [options-json]", "semantic.relations", (args) => {
    const options = json(args[1], {})
    if (
      !options ||
      typeof options !== "object" ||
      Array.isArray(options) ||
      Object.hasOwn(options, "id")
    )
      throw new Error(
        "Expected a relation options object. Pass the entity ID as the first argument.",
      )
    return { input: { ...options, id: args[0] ?? "" } }
  }),
  bind(
    "trace",
    "<id> [context-json] [--max-steps <count>] [--include-editions]",
    "semantic.trace",
    (args) => {
      const flag = args.indexOf("--max-steps")
      return {
        input: {
          id: args[0] ?? "",
          context: json(args[1]?.startsWith("--") ? undefined : args[1], {}),
          ...(args.includes("--include-editions") && { includeEditions: true }),
          ...(flag >= 0 && { maxSteps: Number(args[flag + 1]) }),
        },
      }
    },
  ),
  {
    name: "context",
    arguments:
      "<query> [context-json | --page <url>] | --document <identity-json> [context-json] | --batch <json> | --package <name> --export <name> | --intent <goal> --provider <name>... [--from <directory>] [--context <json>]",
    operation: "docs.context",
  },
  bind(
    "search",
    "<query> [context-json] [--limit <count>] [--cursor <cursor>]",
    "docs.search",
    (args) => {
      const limit = args.indexOf("--limit", 1),
        cursor = args.indexOf("--cursor", 1)
      return {
        input: {
          query: args[0] ?? "",
          ...(args[1] && !args[1].startsWith("--") && { context: json(args[1], {}) }),
          ...(limit >= 0 && { limit: Number(args[limit + 1]) }),
          ...(cursor >= 0 && { cursor: args[cursor + 1] ?? "" }),
        },
      }
    },
  ),
  bind(
    "eval",
    "[dataset] [--run <isolated-run>] [--threshold <recall>] [--answers <file>] [--fix]",
    "docs.eval",
    (args) => {
      const {
        positional: [dataset, ...rest],
        input: { threshold, ...options },
      } = workflowArgs(
        args,
        { run: "run", answers: "answers", threshold: "threshold" },
        { fix: "suggestions" },
      )
      if (rest.length) throw new Error("Unexpected eval argument: " + rest[0])
      const recall = threshold === undefined ? undefined : Number(threshold)
      if (recall !== undefined && (!Number.isFinite(recall) || recall < 0 || recall > 1))
        throw new Error("Expected a recall threshold between 0 and 1.")
      return {
        input: {
          ...options,
          ...(dataset && { dataset }),
          ...(recall !== undefined && { threshold: recall }),
        },
      }
    },
  ),
  jsonCommand("impact-page", "docs.impact.page"),
  bind(
    "review",
    "--against <dist-dir> --baseline-pin <sha256> [--expected-snapshot <sha256>] [--gate report|errors|strict] [--format markdown]",
    "docs.review",
    (args) => {
      const {
        positional,
        input: { format, ...input },
      } = workflowArgs(args, {
        against: "against",
        "baseline-pin": "baselinePin",
        "expected-snapshot": "expectedSnapshot",
        gate: "gate",
        format: "format",
      })
      if (positional.length) throw new Error("Unexpected review argument: " + positional[0])
      if (format !== undefined && format !== "markdown" && format !== "json" && format !== "text")
        throw new Error("Expected --format markdown, json or text.")
      return { input }
    },
  ),
  bind(
    "impact",
    "[--files] [--against <dist-dir>] [--baseline-pin <sha256>] [--expected-snapshot <sha256>] [--format markdown]",
    "docs.impact",
    (args) => {
      const {
        positional,
        input: { files, format, ...input },
      } = workflowArgs(
        args,
        {
          against: "against",
          "baseline-pin": "baselinePin",
          "expected-snapshot": "expectedSnapshot",
          format: "format",
        },
        { files: "files" },
      )
      if (positional.length) throw new Error("Unexpected impact argument: " + positional[0])
      if (format !== undefined && format !== "markdown" && format !== "json" && format !== "text")
        throw new Error("Expected --format markdown, json or text.")
      return { input: { ...input, ...(files && { mode: "files" }) } }
    },
  ),
  {
    name: "context",
    arguments: "--changed [--base <git-ref>] [--against <dist-dir> --baseline-pin <sha256>]",
    operation: "contracts.check",
  },
  {
    name: "check",
    arguments:
      "[--changed] [--base <git-ref>] [--against <dist-dir> --baseline-pin <sha256>] [--expected-snapshot <sha256>]",
    operation: "contracts.check",
  },
  jsonCommand("check-page", "contracts.check.page"),
  {
    name: "derivations",
    arguments:
      "[--document <id>...] [--scope <scope>] [--dimension <name>] [--context <json>] [--source <id>] [--status <state>] [--require-current] [--expected-snapshot <sha256>]",
    operation: "docs.derivations",
  },
  jsonCommand("derivations-page", "docs.derivations.page"),
  {
    name: "derivations",
    arguments:
      "plan [--source-review <sourceReview>] [--document <id>...] [--scope <scope>] [--dimension <name>] [--context <json>] [--source <id>] [--expected-snapshot <sha256>]",
    operation: "docs.derivations.plan",
  },
  { name: "derivations", arguments: "confirm <review>", operation: "docs.derivations.confirm" },
  {
    name: "derivations",
    arguments: "migrate <legacy-publication>",
    operation: "docs.derivations.migrate",
  },
  {
    name: "migrate",
    arguments:
      "<fumadocs|mintlify|docusaurus|starlight|vitepress|nextra|gitbook|lenso> [source] [--scope <scope>] [--source-base <path>] [--locales <en,fr> [--default-locale <en>] [--i18n-parser dot|dir] [--hide-locale never|default-locale|always]] [--preview]",
    operation: "docs.migrate",
  },
  jsonCommand("migrate-page", "docs.migrate.page"),
  jsonCommand("migrate-file", "docs.migrate.file"),
  {
    name: "migrate",
    arguments:
      "<fumadocs|mintlify|docusaurus|starlight|vitepress|nextra|gitbook|lenso> [source] [--scope <scope>] [--source-base <path>] [--locales <en,fr> ...] --write [--expected-plan <sha256>] | --undo --expected-plan <sha256>",
    operation: "docs.migrate.apply",
  },
]

export const commands: readonly Command[] = commandDefinitions.map(
  ({ name, arguments: args, operation }) => ({
    name,
    arguments: args,
    operation,
  }),
)

const commandBindings = new Map<string, CommandBinding[]>()
for (const command of commandDefinitions) {
  if (!("decode" in command)) continue
  const variants = commandBindings.get(command.name)
  if (variants) variants.push(command)
  else commandBindings.set(command.name, [command])
}

/** Commands that are not operations: they describe or serve the operations. */
export const utilityCommands: readonly { name: string; arguments: string; summary: string }[] = [
  {
    name: "start",
    arguments: "[--host <address>] [--port <port>]",
    summary: "Serve a Site built with docs build --ssr, rendering pages on each request.",
  },
  {
    name: "preview",
    arguments: "[--port <port>]",
    summary: "Serve an existing publication without loading project code or rebuilding.",
  },
  {
    name: "init",
    arguments: "[new-or-empty-directory] [--framework solid|react|next | --renderer solid|react]",
    summary: "Create a documentation project for the selected host.",
  },
  {
    name: "dev",
    arguments: "[--port <port>] [--workbench]",
    summary:
      "Build, serve the site, rebuild on every save and update open pages in place; a failed build shows its error on the page.",
  },
  {
    name: "op",
    arguments: "<id> [input-json|-] [--extensions] [--allow read|read,write] [--no-project-code]",
    summary:
      "Run any operation by its ID with JSON input and print the response envelope. Use - to read one JSON input from stdin.",
  },
  {
    name: "operations",
    arguments: "[--extensions]",
    summary: "Print every operation's ID, version, effect and input and output schemas as JSON.",
  },
  {
    name: "guide",
    arguments: "[--advanced]",
    summary: "Print the agent guide for the installed version.",
  },
  {
    name: "verify-examples",
    arguments: "[--example <id>] --allow-execute",
    summary: "Verify the checks declared by trusted documentation examples.",
  },
  {
    name: "lsp",
    arguments: "",
    summary:
      "Serve a language server for Markdown and MDX pages on stdio: diagnostics as you type, completion of routes, anchors, components, props and entity IDs, hover and go to definition.",
  },
  {
    name: "mcp",
    arguments:
      "[--advanced [--extensions]] [--allow read|read,write] [--no-project-code] | --remote <site-url> [--pin <sha256>]",
    summary:
      "Serve the operations as MCP tools on stdio; read-only unless `--allow` adds write. `--remote` serves a deployed static site read-only, verified against its artifact inventory.",
  },
]

/** Every command accepts `--root <dir>` to name the project, for callers that cannot set the working directory. */
export const usage =
  "Usage: docs dev | build | check [--changed] | context <query> [context-json]. See docs guide --advanced for all operations."

/** The commands most projects use, with what each does; `docs --help` prints them. */
const everyday: readonly [string, string][] = [
  ["init [folder]", "Create a new Docs Site project in a new or empty folder."],
  [
    "dev [--port <port>]",
    "Build, serve on http://localhost:4173, rebuild on every save and update open pages.",
  ],
  ["preview [--port <port>]", "Serve the existing static publication."],
  ["build", "Publish the site to dist/site."],
  ["validate", "Compile the project and check links without writing anything."],
  ["new <path>", "Preview a new authored document, then apply its review."],
  ["move <from> <to>", "Preview a document move and its reference edits."],
  ["rename <kind> <from> <to>", "Preview a semantic rename and check references."],
  ["explain <target>", "Show discovery, inheritance, navigation, and provenance."],
  ["fix [file]", "Preview safe fixes and show remaining diagnostics."],
  ["typegen --project", "Print editor types from captured project sources."],
  ["skills [extension]", "List the Skills shipped by enabled extensions."],
  ["check [--changed]", "Check references, links and documentation contracts."],
  [
    "context <query> [context-json]",
    "Find the published sections that answer a question, with their sources.",
  ],
  ["search <query> [context-json]", "Rank published sections for a query."],
  ["impact [--against <dist-dir>]", "List the pages and facts a change makes stale."],
  [
    "verify-examples --allow-execute",
    "Run the type, build and render checks requested by trusted examples.",
  ],
  ["derivations", "Report missing and stale derived editions and review synchronization."],
  ["doctor | audit", "Inspect installed capabilities or check project diagnostics."],
  ["add | eject | upgrade", "Preview and apply a versioned Site resource or template."],
  ["sync <source>", "Fetch a registered source and pin its content."],
  [
    "migrate <framework> [source]",
    "Plan a migration from a supported documentation project. Add --write to apply reviewed pages.",
  ],
  ["mcp", "Serve Context and Check to an agent over MCP on stdio."],
  ["lsp", "Serve diagnostics, completion, hover and definitions to an editor on stdio."],
  ["guide [--advanced]", "Print the agent guide; --advanced lists every operation."],
]

export const help = [
  "Usage: docs <command> [options]",
  "",
  "Commands:",
  ...everyday.map(([command, summary]) => `  ${command.padEnd(32)}${summary}`),
  "",
  "Options:",
  `  ${"--root <dir>".padEnd(32)}The project directory, when the caller cannot set the working directory.`,
  `  ${"--json, --format json|text".padEnd(32)}Choose the output. A terminal gets text and a pipe gets JSON.`,
  "",
  "Run docs guide --advanced for every operation and docs op <id> <input-json> to run one.",
  "",
].join("\n")

const json = (value: string | undefined, fallback: unknown) =>
  value === undefined ? fallback : JSON.parse(value)

function workflowArgs(
  args: readonly string[],
  options: Readonly<Record<string, string>>,
  switches: Readonly<Record<string, string>> = {},
) {
  const { positionals: positional, tokens } = parseArgs({
    args,
    options: Object.fromEntries([
      ...Object.keys(options).map((name) => [name, { type: "string" as const }]),
      ...Object.keys(switches).map((name) => [name, { type: "boolean" as const }]),
    ]),
    allowPositionals: true,
    tokens: true,
  })
  const input: Record<string, string | boolean> = {}
  for (const token of tokens) {
    if (token.kind !== "option") continue
    const field = options[token.name] ?? switches[token.name]!
    if (Object.hasOwn(input, field)) throw new Error("Unexpected option " + token.rawName + ".")
    if (token.value === "") throw new Error(token.rawName + " requires a value.")
    input[field] = token.value ?? true
  }
  return { positional, input }
}

/** The operation request a command spells, or null when the command does not name an operation. */
export function parseCommand(
  name: string | undefined,
  args: readonly string[],
): OperationRequest | null {
  const bindings = name && commandBindings.get(name)
  if (bindings) {
    const binding = bindings.find((variant) => !variant.action || variant.action === args[0])
    if (!binding)
      throw new Error(
        `Expected ${name} ${bindings.map((variant) => variant.arguments).join(" | ")}.`,
      )
    return binding.decode(args)
  }
  switch (name) {
    case "audit":
      if (args.length > 1 || (args.length && args[0] !== "--site"))
        throw new Error("Expected audit [--site].")
      return { operation: "docs.audit", input: args.length ? { site: true } : {} }
    case "sync":
      if (args.length !== 1) throw new Error("Expected docs sync <registered-source>.")
      return parseCommand("sources", ["sync", ...args])
    case "upgrade":
      if (args[0] === "source" || args[0] === "template") return parseCommand("add", args)
      if (args[0] === "content") return parseCommand("content-upgrade", args.slice(1))
      if (args[0] === "extension") return parseCommand("add", args.slice(1))
      throw new Error("Expected upgrade source, template, extension or content.")
    case "registry": {
      const [action, ...rest] = args
      if (!action || !["list", "preview", "apply"].includes(action))
        throw new Error("Expected registry list, preview or apply.")
      const name = action === "list" ? undefined : rest.shift()
      if (action !== "list" && (!name || name.startsWith("--")))
        throw new Error("Expected a registry resource name.")
      const { positional, input } = workflowArgs(rest, {
        package: "package",
        registry: "registry",
        ...(name && { mode: "mode" }),
        ...(action === "apply" && { review: "review" }),
      })
      if (positional.length) throw new Error("Unexpected registry argument.")
      if (!!input.package === !!input.registry || (action === "apply" && !input.review))
        throw new Error("Choose a single registry and supply the review for apply.")
      return { operation: "registry." + action, input: { ...input, ...(name && { name }) } }
    }
    case "eject": {
      const {
        positional: [name, ...rest],
        input: { apply: review, registry, package: pkg },
      } = workflowArgs(args, {
        package: "package",
        registry: "registry",
        apply: "apply",
      })
      if (!name || rest.length)
        throw new Error(
          "Expected eject <resource> [--package <name> | --registry <file>] [--apply <review>].",
        )
      if (registry && pkg) throw new Error("Choose a registry file or a package.")
      const source = registry ? { registry } : { package: pkg ?? "@docs-sdk-dev/site" }
      return {
        operation: "registry.source." + (review ? "apply" : "preview"),
        input: { ...source, name, ...(review && { review }) },
      }
    }
    case "add": {
      if (!args.length || args[0] === "--package" || args[0] === "--registry")
        return parseCommand("registry", [
          "list",
          ...(args.length ? args : ["--package", "@docs-sdk-dev/core"]),
        ])
      if (args[0] === "source" && args.includes("--mode")) {
        const parts = args.slice(1)
        const i = parts.indexOf("--apply")
        if (i >= 0) parts[i] = "--review"
        if (!parts.includes("--package") && !parts.includes("--registry"))
          parts.push("--package", "@docs-sdk-dev/site")
        return parseCommand("registry", [i >= 0 ? "apply" : "preview", ...parts])
      }
      if (args[0] === "source") return parseCommand("eject", args.slice(1))
      if (args[0] !== "template") {
        const parts = [...args]
        const apply = parts.indexOf("--apply")
        if (apply >= 0) parts[apply] = "--review"
        if (!parts.includes("--package") && !parts.includes("--registry"))
          parts.push("--package", "@docs-sdk-dev/core")
        return parseCommand("registry", [apply >= 0 ? "apply" : "preview", ...parts])
      }
      const flag = args.indexOf("--apply")
      const [kind, ...parts] = flag < 0 ? args : args.slice(0, flag)
      const review = flag < 0 ? undefined : args[flag + 1]
      if (
        kind !== "template" ||
        !parts.length ||
        (flag >= 0 && (!review || flag + 2 !== args.length))
      )
        throw new Error(
          "Expected add template <name|package/name> [copy|package] [--apply <review>].",
        )
      const mode = parts.at(-1) === "copy" || parts.at(-1) === "package" ? parts.pop()! : "copy"
      const spec = parts[0]!
      const split = spec.lastIndexOf("/")
      const pkg =
        parts.length === 2 ? spec : split < 0 ? "@docs-sdk-dev/core" : spec.slice(0, split)
      const template = parts.length === 2 ? parts[1]! : spec.slice(split + 1)
      if (parts.length < 1 || parts.length > 2 || !pkg || !template || template.startsWith("-"))
        throw new Error("Expected a template name and an installed package.")
      return {
        operation: "template.registry." + (review ? "apply" : "preview"),
        input: { package: pkg, name: template, mode, ...(review && { review }) },
      }
    }
    case "sources": {
      if (args[0] === "inspect") return { operation: "sources.inspect", input: {} }
      if (args[0] !== "sync" && args[0] !== "restore")
        throw new Error("Expected sources sync or sources restore followed by the source name.")
      return { operation: "sources." + args[0], input: { name: args[1] ?? "" } }
    }
    case "module":
      if (
        args[0] !== "publish" ||
        !(args.length === 1 || (args.length === 3 && args[1] === "--expected-snapshot"))
      )
        throw new Error("Expected module publish [--expected-snapshot <sha256>].")
      return {
        operation: "module.publish",
        input: args.length === 1 ? {} : { expectedSnapshot: args[2] },
      }
    case "build": {
      const pin = args.indexOf("--expected-snapshot")
      const isolated = args.includes("--isolated")
      const ssr = args.includes("--ssr")
      const profile = args.includes("--profile")
      if (isolated && ssr)
        throw new Error(
          "Use docs build --ssr for a deployable Site, or --isolated for a private verification build.",
        )
      const flags = args.filter((_, i) => pin < 0 || (i !== pin && i !== pin + 1))
      if (flags.some((flag) => !["--isolated", "--ssr", "--profile"].includes(flag)))
        throw new Error(
          "Expected docs build [--ssr | --isolated] [--profile] [--expected-snapshot <sha256>].",
        )
      return {
        operation: isolated ? "docs.build.isolated" : "docs.build",
        ...(ssr || profile || pin >= 0
          ? {
              input: {
                ...(ssr && { ssr: true }),
                ...(profile && { profile: true }),
                ...(pin >= 0 && { expectedSnapshot: args[pin + 1] ?? "" }),
              },
            }
          : {}),
      }
    }
    case "deploy": {
      const verify = args[0] === "verify"
      const [target, ...flags] = verify ? args.slice(1) : args
      let hybrid = false
      let revision: string | undefined
      const invalid = () =>
        new Error(
          "Expected docs deploy [verify] <static|node|vercel|cloudflare> [--hybrid] [--revision <build-sha256>].",
        )
      if (!target || !["static", "node", "vercel", "cloudflare"].includes(target)) throw invalid()
      for (let i = 0; i < flags.length; i++) {
        if (flags[i] === "--hybrid" && !hybrid) hybrid = true
        else if (
          flags[i] === "--revision" &&
          revision === undefined &&
          flags[i + 1] &&
          !flags[i + 1]!.startsWith("--")
        )
          revision = flags[++i]
        else throw invalid()
      }
      return {
        operation: verify ? "docs.deploy.verify" : "docs.deploy.prepare",
        input: { target, ...(hybrid && { hybrid }), ...(revision !== undefined && { revision }) },
      }
    }
    case "diagnostics":
    case "validate": {
      const pin = args.indexOf("--expected-snapshot")
      return {
        operation: `docs.${name}`,
        ...(pin >= 0 && { input: { expectedSnapshot: args[pin + 1] ?? "" } }),
      }
    }
    case "template":
    case "explain": {
      if (name === "template" && args[0] !== "inspect")
        throw new Error("Expected template inspect <binding>.")
      const { positional, input } = workflowArgs(name === "template" ? args.slice(1) : args, {
        "expected-snapshot": "expectedSnapshot",
      })
      if (name === "template") {
        if (positional.length !== 1) throw new Error("Expected a template binding.")
        return { operation: "template.inspect", input: { ...input, binding: positional[0] } }
      }
      if (positional.length !== 1) throw new Error("Expected a route, identity, or resource.")
      return { operation: "docs.explain", input: { ...input, target: positional[0] } }
    }
    case "new":
    case "fix": {
      const { positional, input } = workflowArgs(args, {
        apply: "review",
        ...(name === "new" && { title: "title", kind: "format" }),
      })
      if (positional.length > 1 || (name === "new" && !positional.length))
        throw new Error("Expected one content path.")
      return {
        operation: "content." + name + (input.review ? ".apply" : ".preview"),
        input: {
          ...input,
          ...(positional.length && { [name === "new" ? "path" : "file"]: positional[0] }),
        },
      }
    }
    case "move":
    case "rename": {
      const { positional, input } = workflowArgs(
        name === "move" ? ["document", ...args] : args,
        {
          apply: "review",
          dimension: "dimension",
          "expected-snapshot": "expectedSnapshot",
        },
        { redirect: "redirect" },
      )
      if (positional[0] === "undo" && positional.length === 2 && !Object.keys(input).length)
        return { operation: "content.refactor.revert", input: { review: positional[1] } }
      const [kind, from, to] = positional
      if (
        positional.length !== 3 ||
        !["document", "resource", "context", "dimension"].includes(kind!)
      )
        throw new Error("Expected move <from> <to> or rename <kind> <from> <to>.")
      return {
        operation: "content.refactor." + (input.review ? "apply" : "preview"),
        input: { ...input, kind, from, to },
      }
    }
    case "plan-artifacts":
    case "plan-inputs":
    case "template-preview":
    case "preview":
      return {
        operation:
          commands.find((command) => command.name === name)?.operation ?? "template.preview",
        input: {
          planId: args[0] ?? "",
          ...(args[1] !== undefined && { offset: Number(args[1]) }),
          ...(args[2] !== undefined && { limit: Number(args[2]) }),
        },
      }
    case "check": {
      const base = args.indexOf("--base")
      const against = args.indexOf("--against"),
        baselinePin = args.indexOf("--baseline-pin"),
        snapshot = args.indexOf("--expected-snapshot")
      return {
        operation: "contracts.check",
        input: {
          ...(base >= 0 && { base: args[base + 1] ?? "" }),
          ...(args.includes("--changed") && { changed: true }),
          ...(against >= 0 && { against: args[against + 1] ?? "" }),
          ...(baselinePin >= 0 && { baselinePin: args[baselinePin + 1] ?? "" }),
          ...(snapshot >= 0 && { expectedSnapshot: args[snapshot + 1] ?? "" }),
        },
      }
    }
    case "context": {
      if (args[0] === "--document") {
        if (args.length < 2 || args.length > 3)
          throw new Error("Expected a document identity and optional requested context as JSON.")
        return {
          operation: "docs.context",
          input: { document: json(args[1], null), ...(args[2] && { context: json(args[2], {}) }) },
        }
      }
      if (args[0] === "--validate" || args[0] === "--available-values") {
        if (args.length !== 2) throw new Error("Expected one context request as JSON.")
        return { operation: "docs.context." + args[0].slice(2), input: json(args[1], null) }
      }
      if (args[0] === "--batch") {
        if (args.length !== 2) throw new Error("Expected a batch JSON object.")
        return { operation: "docs.context", input: { batch: json(args[1], null) } }
      }
      if (args[0] === "--changed") {
        const flags = new Set(["--base", "--against", "--baseline-pin", "--expected-snapshot"])
        for (let i = 1; i < args.length; i += 2) {
          if (!flags.delete(args[i]!) || !args[i + 1] || args[i + 1]!.startsWith("--"))
            throw new Error("Expected a changed-context baseline or snapshot option.")
        }
        return parseCommand("check", args)
      }
      if (!args[0]?.startsWith("--")) {
        if (args.length === 3 && args[1] === "--page")
          return { operation: "docs.context", input: { query: args[0], page: args[2] } }
        if (args.length > 2 || args[1]?.startsWith("--"))
          throw new Error("Expected a query and optional context JSON.")
        return {
          operation: "docs.context",
          input: { query: args[0] ?? "", ...(args[1] && { context: json(args[1], {}) }) },
        }
      }
      const input: Record<string, unknown> = {}
      const providers: string[] = []
      for (let i = 0; i < args.length; i += 2) {
        const flag = args[i]!,
          value = args[i + 1]
        if (!value || value.startsWith("--")) throw new Error(`Missing value for ${flag}.`)
        if (flag === "--provider") providers.push(value)
        else {
          const key = flag.slice(2)
          if (
            !["--package", "--export", "--from", "--context", "--intent"].includes(flag) ||
            Object.hasOwn(input, key)
          )
            throw new Error(`Unexpected option ${flag}.`)
          input[key] = flag === "--context" ? json(value, {}) : value
        }
      }
      return {
        operation: "docs.context",
        input: { ...input, ...(providers.length && { providers }) },
      }
    }
    case "migrate": {
      const flag = (flagName: string) => args.indexOf(flagName)
      const preview = flag("--preview")
      const pin = flag("--expected-plan")
      const scope = flag("--scope")
      const sourceBase = flag("--source-base")
      const locales = flag("--locales")
      const defaultLocale = flag("--default-locale")
      const parser = flag("--i18n-parser")
      const hide = flag("--hide-locale")
      const write = flag("--write")
      const undo = flag("--undo")
      const languages = locales === -1 ? [] : (args[locales + 1] ?? "").split(",").filter(Boolean)
      // --write may name its folder; the default is content/pages/<scope>.
      const writeValue =
        write !== -1 && args[write + 1] !== undefined && !args[write + 1]!.startsWith("--")
      if (undo >= 0 && (pin < 0 || write >= 0 || preview >= 0))
        throw new Error(
          "--undo requires --expected-plan and cannot be combined with preview or write.",
        )
      if ((pin >= 0 && write < 0 && undo < 0) || (preview >= 0 && write >= 0))
        throw new Error("Use --preview when reading a plan and --expected-plan with --write.")
      const valued = [pin, scope, sourceBase, locales, defaultLocale, parser, hide]
        .filter((index) => index >= 0)
        .flatMap((index) => [index, index + 1])
      const flags = new Set([
        preview,
        undo,
        ...valued,
        ...(write === -1 ? [] : writeValue ? [write, write + 1] : [write]),
      ])
      const positional = args.filter((_, index) => !flags.has(index))
      const input = {
        from: positional[0] ?? "",
        ...(positional[1] ? { source: positional[1] } : {}),
        ...(scope === -1 ? {} : { scope: args[scope + 1] ?? "" }),
        ...(sourceBase === -1 ? {} : { sourceBasePath: args[sourceBase + 1] ?? "" }),
        ...(locales === -1 && defaultLocale === -1
          ? {}
          : {
              i18n: {
                languages,
                // The first listed language is the default unless --default-locale names one.
                defaultLanguage:
                  defaultLocale === -1 ? (languages[0] ?? "") : (args[defaultLocale + 1] ?? ""),
                ...(parser === -1 ? {} : { parser: args[parser + 1] }),
                ...(hide === -1 ? {} : { hideLocale: args[hide + 1] }),
              },
            }),
      }
      return write === -1 && undo === -1
        ? {
            operation: "docs.migrate",
            input: { ...input, ...(preview >= 0 && { includeContent: true }) },
          }
        : {
            operation: "docs.migrate.apply",
            input: {
              ...input,
              ...(undo >= 0 && { revert: true }),
              ...(writeValue ? { target: args[write + 1]! } : {}),
              ...(pin >= 0 && { expectedPlan: args[pin + 1] ?? "" }),
            },
          }
    }
    case "derivations": {
      if (args[0] === "confirm") {
        if (args.length !== 2) throw new Error("Expected one derivation review token.")
        return { operation: "docs.derivations.confirm", input: { review: args[1] } }
      }
      if (args[0] === "migrate") {
        if (args.length !== 2) throw new Error("Expected one legacy publication directory.")
        return { operation: "docs.derivations.migrate", input: { publication: args[1] } }
      }
      const plan = args[0] === "plan"
      const flags: Record<string, string> = {
        "--document": "document",
        "--scope": "scope",
        "--dimension": "dimension",
        "--context": "context",
        "--source": "source",
        "--expected-snapshot": "expectedSnapshot",
        ...(plan ? { "--source-review": "sourceReview" } : { "--status": "status" }),
      }
      const input: Record<string, unknown> = {}
      for (let index = plan ? 1 : 0; index < args.length; index++) {
        const flag = args[index]!
        if (!plan && flag === "--require-current") {
          input.requireCurrent = true
          continue
        }
        const key = flags[flag]
        const value = args[++index]
        if (
          !Object.hasOwn(flags, flag) ||
          !key ||
          !value ||
          value.startsWith("--") ||
          (key !== "document" && Object.hasOwn(input, key))
        )
          throw new Error(`Invalid derivation argument ${flag}.`)
        const previous = input[key]
        input[key] =
          key === "context"
            ? json(value, {})
            : key === "document" && previous !== undefined
              ? [previous].flat().concat(value)
              : value
      }
      return { operation: plan ? "docs.derivations.plan" : "docs.derivations", input }
    }
    default:
      return null
  }
}
