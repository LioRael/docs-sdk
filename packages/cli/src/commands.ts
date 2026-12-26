import { parseArgs, type ParseArgsConfig } from "node:util"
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
  bind(
    "connect",
    "[url] [--from <directory>] [--context <json>] [--adapt] [--guide <slug>]",
    "docs.connect",
    (args) => {
      const {
        positional: [url, ...rest],
        input: { context, ...input },
      } = workflowArgs(
        args,
        { from: "from", context: "context", guide: "guide" },
        { adapt: "adapt" },
      )
      if (rest.length) throw new Error("Expected at most one guide URL.")
      return {
        input: {
          ...input,
          ...(url && { url }),
          ...(typeof context === "string" && { context: json(context, {}) }),
        },
      }
    },
  ),
  bind(
    "upgrade-guide",
    "<package> --before <directory> --after <directory> [--before-pin <sha256>] [--after-pin <sha256>] [--context <json>] [--file <file>...] [--migration <export>] [--example <export>...]",
    "docs.upgrade-guide",
    (args) => {
      const {
        positional: [name, ...rest],
        input: { context, ...input },
        repeated,
      } = workflowArgs(
        args,
        {
          before: "before",
          after: "after",
          "before-pin": "beforePin",
          "after-pin": "afterPin",
          context: "context",
          file: "files",
          migration: "migration",
          example: "examples",
        },
        {},
        ["files", "examples"],
      )
      if (!name || rest.length || !input.before || !input.after)
        throw new Error(
          "Expected upgrade-guide <package> --before <directory> --after <directory>.",
        )
      return {
        input: {
          package: name,
          ...input,
          ...repeated,
          ...(typeof context === "string" && { context: json(context, {}) }),
        },
      }
    },
  ),
  bind(
    "verify-guide",
    "<source> --allow-execute [--expected-digest <sha256>]",
    "guides.verify",
    (args) => {
      const {
        positional: [source, ...rest],
        input,
      } = workflowArgs(
        args,
        { "expected-digest": "expectedDigest" },
        { "allow-execute": "allowExecute" },
      )
      if (!source || rest.length) throw new Error("Expected one Markdown tutorial path.")
      return { input: { source, ...input } }
    },
  ),
  bind("error", "<code-or-message>", "docs.error", (args) => ({
    input: { message: args.join(" ") },
  })),
  jsonCommand("insights", "docs.insights"),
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
    const { positional, input } = workflowArgs(args, {}, { project: "project" })
    if (positional.length || input.project !== true) throw new Error("Expected typegen --project.")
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
  {
    name: "registry",
    arguments: "migrate <file>",
    operation: "registry.migrate.preview",
  },
  {
    name: "registry",
    arguments: "migrate <file> --apply <review>",
    operation: "registry.migrate.apply",
  },
  bind("templates", "[package]", "template.registry.list", (args) => {
    const {
      positional: [name, ...rest],
    } = workflowArgs(args, {})
    if (rest.length) throw new Error("Expected templates [package].")
    return {
      input: { package: name ?? "@docs-sdk-dev/core" },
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
      const { positional, input } = workflowArgs(args, {
        "expected-snapshot": "expectedSnapshot",
        "private-output": "privateOutput",
      })
      if (positional.length) throw new Error("Unexpected prepare-web argument.")
      return { ...(Object.keys(input).length && { input }) }
    },
  ),
  bind(
    "diff",
    "<baseline-dir> [--baseline-pin <sha256>] [--current-pin <sha256>]",
    "docs.diff",
    (args) => {
      const {
        positional: [against, ...rest],
        input,
      } = workflowArgs(args, {
        "baseline-pin": "baselinePin",
        "current-pin": "currentPin",
      })
      if (!against || rest.length) throw new Error("Expected one baseline directory.")
      return { input: { against, ...input } }
    },
  ),
  jsonCommand("diff-page", "docs.diff.page"),
  bind("history", "[<request-json>]", "docs.history", (args) => {
    const {
      positional: [request, ...rest],
    } = workflowArgs(args, {})
    if (rest.length) throw new Error("Expected one history request as JSON.")
    return { ...(request && { input: json(request, {}) }) }
  }),
  bind("rollback", "<revision> <expected-current>", "docs.rollback", (args) => {
    const {
      positional: [revision, expectedCurrent, ...rest],
    } = workflowArgs(args, {})
    if (!revision || !expectedCurrent || rest.length)
      throw new Error("Expected the revision and current revision.")
    return { input: { revision, expectedCurrent } }
  }),
  bind("verify", "[--revision <sha256>] [--against <dist-dir>]", "docs.verify", (args) => {
    const { positional, input } = workflowArgs(args, {
      revision: "expectedRevision",
      against: "against",
    })
    if (positional.length) throw new Error("Unexpected verify argument.")
    return { input }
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
    const {
      positional: [file, edit, expectedRevision, ...rest],
    } = workflowArgs(args, {}, { "no-project-code": "noProjectCode" })
    if (!file || rest.length || (edit && !expectedRevision))
      throw new Error("Expected a file and an optional edit with its revision.")
    return {
      input: {
        file,
        ...(edit && { edit: json(edit, null), expectedRevision }),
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
    const {
      positional: [planId, ...rest],
    } = workflowArgs(args, {})
    if (!planId || rest.length) throw new Error("Expected one template plan ID.")
    return { input: { planId } }
  }),
  bind(
    "read",
    "<identity-json> [section] [heading] [--context <json>] [--format markdown]",
    "docs.read",
    (args) => {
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
    },
  ),
  bind("projection-catalog", "<inventory-sha256>", "docs.projection.catalog", (args) => {
    const {
      positional: [expectedInventoryRevision, ...rest],
    } = workflowArgs(args, {})
    if (!expectedInventoryRevision || rest.length)
      throw new Error("Expected one inventory revision.")
    return { input: { expectedInventoryRevision } }
  }),
  jsonCommand("projections", "docs.projections"),
  jsonCommand("read-chunk", "docs.read.chunk"),
  bind("entities", "[options-json]", "semantic.entities", (args) => {
    const {
      positional: [options, ...rest],
    } = workflowArgs(args, {})
    if (rest.length) throw new Error("Expected one entity query as JSON.")
    return { input: json(options, {}) }
  }),
  bind("entity", "<id> [context-json] [--no-relations]", "semantic.entity", (args) => {
    const {
      positional: [id, context, ...rest],
      input,
    } = workflowArgs(
      args,
      {},
      {
        "no-relations": "omitRelations",
      },
    )
    if (!id || rest.length) throw new Error("Expected an entity ID and optional Context JSON.")
    return {
      input: {
        id,
        context: json(context, {}),
        ...(input.omitRelations && { includeRelations: false }),
      },
    }
  }),
  bind("relations", "<id> [options-json]", "semantic.relations", (args) => {
    const {
      positional: [id, request, ...rest],
    } = workflowArgs(args, {})
    if (!id || rest.length) throw new Error("Expected an entity ID and optional relation options.")
    const options = json(request, {})
    if (
      !options ||
      typeof options !== "object" ||
      Array.isArray(options) ||
      Object.hasOwn(options, "id")
    )
      throw new Error(
        "Expected a relation options object. Pass the entity ID as the first argument.",
      )
    return { input: { ...options, id } }
  }),
  bind(
    "trace",
    "<id> [context-json] [--max-steps <count>] [--include-editions]",
    "semantic.trace",
    (args) => {
      const {
        positional: [id, context, ...rest],
        input,
      } = workflowArgs(args, { "max-steps": "maxSteps" }, { "include-editions": "includeEditions" })
      if (!id || rest.length) throw new Error("Expected an entity ID and optional Context JSON.")
      return {
        input: {
          id,
          context: json(context, {}),
          ...(input.includeEditions && { includeEditions: true }),
          ...(input.maxSteps && { maxSteps: Number(input.maxSteps) }),
        },
      }
    },
  ),
  {
    name: "context",
    arguments:
      "<query> [context-json] [--project <directory>] [--limit <count>] [--compact] | <query> --page <url> [--limit <count>] [--compact] | --document <identity-json> [context-json] | --batch <json> | --package <name> --export <name> [--from <directory>] [--context <json>]",
    operation: "docs.context",
  },
  bind(
    "search",
    "<query> [context-json] [--limit <count>] [--cursor <cursor>]",
    "docs.search",
    (args) => {
      const {
        positional: [query, context, ...rest],
        input,
      } = workflowArgs(args, {
        limit: "limit",
        cursor: "cursor",
      })
      if (!query || rest.length)
        throw new Error("Expected a search query and optional Context JSON.")
      return {
        input: {
          query,
          ...(context && { context: json(context, {}) }),
          ...(input.limit && { limit: Number(input.limit) }),
          ...(input.cursor && { cursor: input.cursor }),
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
  bind(
    "autopilot",
    "init",
    "autopilot.init",
    (args) => {
      if (args.length !== 1) throw new Error("Expected autopilot init.")
      return {}
    },
    "init",
  ),
  bind(
    "autopilot",
    "run [--since <git-ref>] [--code <directory>...] [--against <dist-dir> --baseline-pin <sha256>] [--insights <file>] [--request <text>] [--agent | --proposal <json>] [--examples] [--allow-execute] [--expected-snapshot <sha256>] [--format markdown]",
    "autopilot.run",
    (args) => {
      const {
        positional,
        input: { proposal, format, ...input },
        repeated,
      } = workflowArgs(
        args.slice(1),
        {
          since: "since",
          code: "code",
          against: "against",
          "baseline-pin": "baselinePin",
          insights: "insights",
          request: "request",
          proposal: "proposal",
          "expected-snapshot": "expectedSnapshot",
          format: "format",
        },
        { agent: "agent", "allow-execute": "allowExecute", examples: "examples" },
        ["code"],
      )
      if (
        positional.length ||
        (format !== undefined && !["text", "json", "markdown"].includes(String(format)))
      )
        throw new Error("Unexpected autopilot run argument.")
      return {
        input: {
          ...input,
          ...repeated,
          ...(typeof proposal === "string" && { proposal: json(proposal, {}) }),
        },
      }
    },
    "run",
  ),
  bind(
    "autopilot",
    "history [--limit <count>]",
    "autopilot.history",
    (args) => {
      const { positional, input } = workflowArgs(args.slice(1), { limit: "limit" })
      if (positional.length) throw new Error("Expected autopilot history [--limit <count>].")
      return { input: input.limit ? { limit: Number(input.limit) } : {} }
    },
    "history",
  ),
  bind(
    "autopilot",
    "acknowledge <review> <finding> <fingerprint> [--undo]",
    "autopilot.acknowledge",
    (args) => {
      const { positional, input } = workflowArgs(args.slice(1), {}, { undo: "undo" })
      const [review, finding, fingerprint] = positional
      if (positional.length !== 3 || !finding || !/^\d+$/.test(finding))
        throw new Error("Expected autopilot acknowledge <review> <finding> <fingerprint> [--undo].")
      return { input: { review, finding: Number(finding), fingerprint, ...input } }
    },
    "acknowledge",
  ),
  ...["show", "references", "apply", "revert"].map((action) =>
    bind(
      "autopilot",
      action + " <review>",
      "autopilot." + action,
      (args) => {
        if (args.length !== 2) throw new Error("Expected autopilot " + action + " <review>.")
        return { input: { review: args[1] } }
      },
      action,
    ),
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
    arguments:
      "[new-or-empty-directory] [--components] [--framework solid|react|next | --renderer solid|react]",
    summary: "Create a documentation project for the selected host.",
  },
  {
    name: "studio",
    arguments: "[--port <port>] [--ssr] [--agent] [--allow-execute]",
    summary: "Edit in DevTools and review Autopilot changes on your local site.",
  },
  {
    name: "dev",
    arguments: "[--port <port>] [--workbench] [--ssr]",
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
    arguments: "[--topic <topic> | --operation <id> | --advanced]",
    summary: "Find a workflow or exact operation contract for the installed version.",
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
      "[--topic <topic> | --advanced [--extensions]] [--allow read|read,write] [--no-project-code] | --remote <site-url> [--pin <sha256>]",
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
  ["studio [--port <port>]", "Edit pages and review Autopilot runs in local DevTools."],
  ["autopilot init | run | history", "Check docs and review proposed edits before applying them."],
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
  ["connect [url]", "Match a guide to the current project without sending its manifest."],
  ["error <code-or-message>", "Find causes, fixes and reference links for a pasted diagnostic."],
  ["verify-guide <source> --allow-execute", "Check a trusted tutorial in a temporary workspace."],
  [
    "upgrade-guide <package> --before <dir> --after <dir>",
    "Review installed documentation and affected files.",
  ],
  [
    "insights <request-json>",
    "Turn public counters and reviewed questions into maintenance tasks.",
  ],
  ["doctor | audit", "Inspect installed capabilities or check project diagnostics."],
  ["add | eject | upgrade", "Preview and apply a versioned Site resource or template."],
  ["sync <source>", "Fetch a registered source and pin its content."],
  [
    "migrate <framework> [source]",
    "Plan a migration from a supported documentation project. Add --write to apply reviewed pages.",
  ],
  ["mcp", "Serve Context and Check to an agent over MCP on stdio."],
  ["lsp", "Serve diagnostics, completion, hover and definitions to an editor on stdio."],
  ["guide [--topic <topic>]", "Find one workflow, or use --operation <id> for an exact contract."],
]

export const help = [
  "Usage: docs <command> [options]",
  "",
  "Commands:",
  ...everyday.map(([command, summary]) => `  ${command.padEnd(31)} ${summary}`),
  "",
  "Options:",
  `  ${"--root <dir>".padEnd(32)}The project directory, when the caller cannot set the working directory.`,
  `  ${"--json, --format json|text".padEnd(32)}Choose the output. A terminal gets text and a pipe gets JSON.`,
  "",
  "Run docs guide --advanced for every operation and docs op <id> <input-json> to run one.",
  "",
].join("\n")

const json = (value: string | undefined, fallback: unknown) =>
  value === undefined ? fallback : (JSON.parse(value) as unknown)

function optionSpec(
  options: Readonly<Record<string, string>>,
  switches: Readonly<Record<string, string>>,
) {
  return Object.fromEntries<NonNullable<ParseArgsConfig["options"]>[string]>([
    ...Object.keys(options).map((name) => [name, { type: "string" }] as const),
    ...Object.keys(switches).map(
      (name) => [name, { type: "boolean", ...(name === "help" && { short: "h" }) }] as const,
    ),
  ])
}

export function workflowArgs(
  args: readonly string[],
  options: Readonly<Record<string, string>>,
  switches: Readonly<Record<string, string>> = {},
  repeatable: readonly string[] = [],
) {
  const { positionals: positional, tokens } = parseArgs({
    args,
    options: optionSpec(options, switches),
    allowPositionals: true,
    tokens: true,
  })
  const input: Record<string, string | boolean> = {}
  const repeated: Record<string, string[]> = {}
  for (const token of tokens) {
    if (token.kind !== "option") continue
    const field = options[token.name] ?? switches[token.name]!
    if (token.value === "") throw new Error(token.rawName + " requires a value.")
    if (token.value !== undefined && repeatable.includes(field)) {
      ;(repeated[field] ??= []).push(token.value)
      continue
    }
    if (Object.hasOwn(input, field)) throw new Error("Unexpected option " + token.rawName + ".")
    input[field] = token.value ?? true
  }
  return { positional, input, repeated }
}

/** Extract declared options without consuming another command's options or literal arguments after --. */
function extractOptions(
  args: readonly string[],
  options: Readonly<Record<string, string>>,
  switches: Readonly<Record<string, string>>,
) {
  const { tokens } = parseArgs({
    args,
    options: optionSpec(options, switches),
    strict: false,
    allowPositionals: true,
    tokens: true,
  })
  const take = new Set<number>()
  for (const token of tokens) {
    if (token.kind !== "option") continue
    if (Object.hasOwn(options, token.name)) {
      if (!token.value || (!token.inlineValue && token.value.startsWith("-")))
        throw new Error("Expected a value for " + token.rawName + ".")
      if (!token.inlineValue) take.add(token.index + 1)
    } else if (!Object.hasOwn(switches, token.name)) continue
    take.add(token.index)
  }
  return {
    args: args.filter((_, index) => !take.has(index)),
    input: workflowArgs(
      args.filter((_, index) => take.has(index)),
      options,
      switches,
    ).input,
  }
}

export function decodeInvocation(args: readonly string[], terminal: boolean) {
  const {
    args: [command, ...rest],
    input,
  } = extractOptions(args, { root: "root", format: "format" }, { json: "json", help: "help" })
  const explicit = input.format ?? (input.json ? "json" : undefined)
  if (input.json && input.format !== undefined)
    throw new Error("Use one output option, --json or --format.")
  if (
    explicit !== undefined &&
    explicit !== "json" &&
    explicit !== "text" &&
    !(
      explicit === "markdown" &&
      ((command === "autopilot" && ["run", "show"].includes(rest[0] ?? "")) ||
        command === "review" ||
        command === "impact" ||
        command === "upgrade-guide" ||
        command === "read")
    )
  )
    throw new Error("Unexpected output format " + explicit + ".")
  return {
    command,
    args: rest,
    root: typeof input.root === "string" ? input.root : undefined,
    help: input.help === true,
    explicit,
    format:
      explicit === "text" || (explicit === undefined && terminal)
        ? ("text" as const)
        : ("json" as const),
  }
}

export function decodeOperationSwitches(command: string | undefined, args: readonly string[]) {
  const { input, args: remaining } = extractOptions(
    args,
    {},
    {
      "no-project-code": "noProjectCode",
      ...(command === "context" && { "gap-report": "gapReport" }),
    },
  )
  return {
    args: remaining,
    allowProjectCode: input.noProjectCode !== true,
    gapReport: input.gapReport === true,
  }
}

/** Decide whether typegen reads an installed publication using the same option syntax as project type generation. */
export function decodeTypegen(args: readonly string[]) {
  const {
    positional: [directory, ...rest],
    input,
  } = workflowArgs(args, { pin: "pin" }, { project: "project", "no-project-code": "noProjectCode" })
  if (input.project === true) {
    if (directory || input.pin !== undefined) throw new Error("Expected docs typegen --project.")
    return { project: true as const }
  }
  if (rest.length || input.noProjectCode || (input.pin !== undefined && !directory))
    throw new Error("Expected docs typegen [publication-dir [--pin <inventory-sha256>]].")
  return {
    project: false as const,
    directory,
    pin: typeof input.pin === "string" ? input.pin : undefined,
  }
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
    case "audit": {
      const { positional, input } = workflowArgs(args, {}, { site: "site" })
      if (positional.length) throw new Error("Expected audit [--site].")
      return { operation: "docs.audit", input }
    }
    case "sync":
      return parseCommand("sources", ["sync", ...args])
    case "upgrade":
      if (args[0] === "source" || args[0] === "template") return parseCommand("add", args)
      if (args[0] === "content") return parseCommand("content-upgrade", args.slice(1))
      if (args[0] === "extension") return parseCommand("add", args.slice(1))
      throw new Error("Expected upgrade source, template, extension or content.")
    case "registry": {
      const [action, ...rest] = args
      if (action === "migrate") {
        const {
          positional: [file, ...extra],
          input: { review },
        } = workflowArgs(rest, {
          apply: "review",
        })
        if (!file || extra.length)
          throw new Error("Expected registry migrate <file> [--apply <review>].")
        return {
          operation: review ? "registry.migrate.apply" : "registry.migrate.preview",
          input: { file, ...(review && { review }) },
        }
      }
      if (!action || !["list", "preview", "apply"].includes(action))
        throw new Error("Expected registry list, preview, apply or migrate.")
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
      const isFlag = (value: string | undefined, flag: string) =>
        value === flag || value?.startsWith(flag + "=") === true
      const hasFlag = (values: readonly string[], flag: string) =>
        values.some((value) => isFlag(value, flag))
      if (!args.length || isFlag(args[0], "--package") || isFlag(args[0], "--registry"))
        return parseCommand("registry", [
          "list",
          ...(args.length ? args : ["--package", "@docs-sdk-dev/core"]),
        ])
      if (args[0] !== "template") {
        const source = args[0] === "source"
        const values = source ? args.slice(1) : args
        if (source && !hasFlag(values, "--mode")) return parseCommand("eject", values)
        const parts = values.map((value) =>
          isFlag(value, "--apply") ? "--review" + value.slice("--apply".length) : value,
        )
        if (!hasFlag(parts, "--package") && !hasFlag(parts, "--registry"))
          parts.push("--package", source ? "@docs-sdk-dev/site" : "@docs-sdk-dev/core")
        return parseCommand("registry", [
          hasFlag(values, "--apply") ? "apply" : "preview",
          ...parts,
        ])
      }
      const {
        positional: parts,
        input: { review },
      } = workflowArgs(args.slice(1), { apply: "review" })
      if (!parts.length)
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
      const {
        positional: [action, source, ...rest],
      } = workflowArgs(args, {})
      if (action === "inspect" && source === undefined)
        return { operation: "sources.inspect", input: {} }
      if (
        (action !== "sync" && action !== "restore") ||
        !source ||
        source.startsWith("-") ||
        rest.length
      )
        throw new Error("Expected sources inspect, sources sync <name> or sources restore <name>.")
      return { operation: "sources." + action, input: { name: source } }
    }
    case "module": {
      if (args[0] !== "publish")
        throw new Error("Expected module publish [--expected-snapshot <sha256>].")
      const { positional, input } = workflowArgs(args.slice(1), {
        "expected-snapshot": "expectedSnapshot",
      })
      if (positional.length) throw new Error("Unexpected module publish argument.")
      return { operation: "module.publish", input }
    }
    case "build": {
      const {
        positional,
        input: { isolated, ...input },
      } = workflowArgs(
        args,
        {
          "expected-snapshot": "expectedSnapshot",
        },
        { isolated: "isolated", ssr: "ssr", profile: "profile" },
      )
      if (positional.length)
        throw new Error(
          "Expected docs build [--ssr | --isolated] [--profile] [--expected-snapshot <sha256>].",
        )
      if (isolated && input.ssr)
        throw new Error(
          "Use docs build --ssr for a deployable Site, or --isolated for a private verification build.",
        )
      return {
        operation: isolated ? "docs.build.isolated" : "docs.build",
        ...(Object.keys(input).length && { input }),
      }
    }
    case "deploy": {
      const verify = args[0] === "verify"
      const {
        positional: [target, ...rest],
        input,
      } = workflowArgs(
        verify ? args.slice(1) : args,
        { revision: "revision" },
        { hybrid: "hybrid" },
      )
      if (!target || !["static", "node", "vercel", "cloudflare"].includes(target) || rest.length)
        throw new Error(
          "Expected docs deploy [verify] <static|node|vercel|cloudflare> [--hybrid] [--revision <build-sha256>].",
        )
      return {
        operation: verify ? "docs.deploy.verify" : "docs.deploy.prepare",
        input: { target, ...input },
      }
    }
    case "diagnostics":
    case "validate": {
      const { positional, input } = workflowArgs(args, { "expected-snapshot": "expectedSnapshot" })
      if (positional.length) throw new Error("Unexpected " + name + " argument.")
      return { operation: `docs.${name}`, ...(Object.keys(input).length && { input }) }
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
    case "preview": {
      const {
        positional: [planId, offset, limit, ...rest],
      } = workflowArgs(args, {})
      if (
        !planId ||
        rest.length ||
        (offset !== undefined && !/^\d+$/.test(offset)) ||
        (limit !== undefined && !/^\d+$/.test(limit))
      )
        throw new Error("Expected " + name + " <plan> [offset] [limit].")
      return {
        operation:
          commands.find((command) => command.name === name)?.operation ?? "template.preview",
        input: {
          planId,
          ...(offset !== undefined && { offset: Number(offset) }),
          ...(limit !== undefined && { limit: Number(limit) }),
        },
      }
    }
    case "check": {
      const { positional, input } = workflowArgs(
        args,
        {
          base: "base",
          against: "against",
          "baseline-pin": "baselinePin",
          "expected-snapshot": "expectedSnapshot",
        },
        { changed: "changed" },
      )
      if (positional.length) throw new Error("Unexpected check argument.")
      return { operation: "contracts.check", input }
    }
    case "context": {
      if (args[0] === "--changed") return parseCommand("check", args)
      const { input, positional } = workflowArgs(
        args,
        {
          document: "document",
          page: "page",
          limit: "limit",
          validate: "validate",
          "available-values": "availableValues",
          project: "project",
          batch: "batch",
          package: "package",
          export: "export",
          from: "from",
          context: "context",
        },
        { compact: "compact" },
      )
      const mode = [
        ["document", "docs.context"],
        ["page", "docs.context"],
        ["validate", "docs.context.validate"],
        ["availableValues", "docs.context.available-values"],
        ["batch", "docs.context"],
        ["package", "docs.context"],
      ].filter(([name]) => Object.hasOwn(input, name!))
      if (mode.length > 1) throw new Error("Choose one Docs Context input mode.")
      const [name, operation] = mode[0] ?? []
      const bounds = {
        ...(input.limit !== undefined && { limit: Number(input.limit) }),
        ...(input.compact && { view: "compact" }),
      }
      if (input.compact) {
        if (name && name !== "page") throw new Error("--compact requires a Context query.")
        delete input.compact
      }
      if (input.limit !== undefined) {
        if (name && name !== "page") throw new Error("--limit requires a Context query.")
        delete input.limit
      }
      if (input.project !== undefined) {
        if (name || Object.keys(input).length !== 1 || !positional[0] || positional.length > 2)
          throw new Error("Expected context <query> [context-json] --project <directory>.")
        return {
          operation: "docs.context",
          input: {
            query: positional[0],
            project: input.project,
            ...bounds,
            ...(positional[1] && { context: json(positional[1], {}) }),
          },
        }
      }
      if (name === "package") {
        const { package: pkg, export: member, from, context } = input
        if (positional.length || typeof pkg !== "string" || typeof member !== "string")
          throw new Error("Expected --package <name> and --export <name>.")
        return {
          operation: "docs.context",
          input: {
            package: pkg,
            export: member,
            ...(from !== undefined && { from }),
            ...(typeof context === "string" && { context: json(context, {}) }),
          },
        }
      }
      if (Object.keys(input).length !== mode.length)
        throw new Error("Unexpected option for this Docs Context input mode.")
      if (name === "document") {
        if (positional.length > 1)
          throw new Error("Expected a document identity and optional requested context as JSON.")
        return {
          operation: "docs.context",
          input: {
            document: json(String(input.document), null),
            ...(positional[0] && { context: json(positional[0], {}) }),
          },
        }
      }
      if (name === "page") {
        if (positional.length !== 1) throw new Error("Expected a query with --page <path>.")
        return {
          operation: "docs.context",
          input: { query: positional[0], page: input.page, ...bounds },
        }
      }
      if (name) {
        if (positional.length) throw new Error("Expected one context request as JSON.")
        const request = json(String(input[name]), null)
        return { operation: operation!, input: name === "batch" ? { batch: request } : request }
      }
      if (positional.length > 2) throw new Error("Expected a query and optional context JSON.")
      return {
        operation: "docs.context",
        input: {
          query: positional[0] ?? "",
          ...bounds,
          ...(positional[1] && { context: json(positional[1], {}) }),
        },
      }
    }
    case "migrate": {
      const endOfOptions = args.indexOf("--")
      const options = endOfOptions < 0 ? args : args.slice(0, endOfOptions)
      if (options.some((arg) => arg === "--write-target" || arg.startsWith("--write-target=")))
        throw new Error("Set the migration target with --write <directory>.")
      const normalized = args.map((arg, index) => {
        if (index >= options.length) return arg
        if (arg.startsWith("--write=")) return "--write-target=" + arg.slice("--write=".length)
        return arg === "--write" &&
          index + 1 < options.length &&
          !options[index + 1]!.startsWith("-")
          ? "--write-target"
          : arg
      })
      const {
        positional: [from, source, ...rest],
        input,
      } = workflowArgs(
        normalized,
        {
          "expected-plan": "expectedPlan",
          scope: "scope",
          "source-base": "sourceBasePath",
          locales: "locales",
          "default-locale": "defaultLocale",
          "i18n-parser": "parser",
          "hide-locale": "hideLocale",
          "write-target": "target",
        },
        { preview: "preview", write: "write", undo: "undo" },
      )
      const {
        expectedPlan,
        scope,
        sourceBasePath,
        locales,
        defaultLocale,
        parser,
        hideLocale,
        target,
        preview,
        write: writeDefault,
        undo,
      } = input
      if (!from || rest.length || (writeDefault && target))
        throw new Error("Expected migrate <framework> [source] with migration options.")
      if (undo && (!expectedPlan || writeDefault || target || preview))
        throw new Error(
          "--undo requires --expected-plan and cannot be combined with preview or write.",
        )
      if (
        (expectedPlan && !writeDefault && !target && !undo) ||
        (preview && (writeDefault || target))
      )
        throw new Error("Use --preview when reading a plan and --expected-plan with --write.")
      if ((parser || hideLocale) && !locales && !defaultLocale)
        throw new Error("An i18n parser or hidden locale requires declared locales.")
      const languages = typeof locales === "string" ? locales.split(",").filter(Boolean) : []
      const settings = {
        from,
        ...(source && { source }),
        ...(scope && { scope }),
        ...(sourceBasePath && { sourceBasePath }),
        ...((locales || defaultLocale) && {
          i18n: {
            languages,
            defaultLanguage: defaultLocale ?? languages[0] ?? "",
            ...(parser && { parser }),
            ...(hideLocale && { hideLocale }),
          },
        }),
      }
      return !writeDefault && !target && !undo
        ? {
            operation: "docs.migrate",
            input: { ...settings, ...(preview && { includeContent: true }) },
          }
        : {
            operation: "docs.migrate.apply",
            input: {
              ...settings,
              ...(undo && { revert: true }),
              ...(target && { target }),
              ...(expectedPlan && { expectedPlan }),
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
      const {
        positional,
        input: { context, ...input },
        repeated: { document },
      } = workflowArgs(
        plan ? args.slice(1) : args,
        {
          document: "document",
          scope: "scope",
          dimension: "dimension",
          context: "context",
          source: "source",
          "expected-snapshot": "expectedSnapshot",
          ...(plan ? { "source-review": "sourceReview" } : { status: "status" }),
        },
        plan ? {} : { "require-current": "requireCurrent" },
        ["document"],
      )
      if (positional.length) throw new Error("Unexpected derivations argument.")
      return {
        operation: plan ? "docs.derivations.plan" : "docs.derivations",
        input: {
          ...input,
          ...(typeof context === "string" && { context: json(context, {}) }),
          ...(document && { document: document.length === 1 ? document[0] : document }),
        },
      }
    }
    default:
      return null
  }
}
