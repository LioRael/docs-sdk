import { starterArgs } from "create-docs-sdk"
import { readCollection } from "./fixtures/read-collection.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { readFile, readdir } from "node:fs/promises"
import { createCompiler, documentMarkdown } from "@docs-sdk-dev/core"
import { commands, operations, parseCommand, utilityCommands } from "@docs-sdk-dev/cli"
import { decodeTypegen } from "../packages/cli/src/commands.ts"
import { cliCommands, cliReference } from "../apps/playground/content/cli-reference.ts"

// Arguments that satisfy each command's spelling, so parsing can be checked against the table.
const review = "e".repeat(64)
const samples: Record<string, string[]> = {
  "autopilot.init": ["init"],
  "autopilot.run": ["run", "--since", "HEAD"],
  "autopilot.history": ["history", "--limit", "4"],
  "autopilot.show": ["show", review],
  "autopilot.references": ["references", review],
  "autopilot.acknowledge": ["acknowledge", review, "0", review, "--undo"],
  "autopilot.apply": ["apply", review],
  "autopilot.revert": ["revert", review],
  "docs.connect": ["--adapt"],
  "docs.error": ["DOCS_VALUE_CYCLE"],
  "docs.insights": ["{}"],
  "guides.verify": ["tutorial.md", "--allow-execute"],
  "docs.upgrade-guide": ["widgets", "--before", "previous", "--after", "next"],
  "docs.explain": ["/guide/start/"],
  "docs.project-types": ["--project"],
  "extension.skills": ["demo", "--read"],
  "content.new.preview": ["guide/start"],
  "content.new.apply": ["guide/start", "--apply", review],
  "content.fix.preview": [],
  "content.fix.apply": ["--apply", review],
  "content.refactor.preview": ["guide/start", "guide/end"],
  "content.refactor.apply": ["guide/start", "guide/end", "--apply", review],
  "content.refactor.revert": ["undo", review],
  "rename:content.refactor.preview": ["resource", "template:start", "end"],
  "rename:content.refactor.apply": ["resource", "template:start", "end", "--apply", review],
  "add:registry.list": [],
  "add:registry.preview": ["notion"],
  "add:registry.apply": ["notion", "--apply", review],
  "upgrade:registry.preview": ["extension", "notes", "--package", "sample"],
  "content.scaffold.preview": ["preview", "{}"],
  "content.scaffold.apply": ["apply", "{}"],
  "registry.list": ["list", "--package", "example"],
  "registry.preview": ["preview", "theme", "--registry", "registry.json"],
  "registry.apply": ["apply", "theme", "--registry", "registry.json", "--review", "a".repeat(64)],
  "registry.migrate.preview": ["migrate", "content/guide.md"],
  "registry.migrate.apply": ["migrate", "content/guide.md", "--apply", review],
  "docs.audit": ["--site"],
  "resources.coverage": ["coverage", "{}"],
  "resources.plan": ["plan", "{}"],
  "resources.materialize": ["materialize", "{}"],
  "resources.validate": ["validate", "{}"],
  "resources.variants": ["variants", "{}"],
  "docs.context.validate": ["--validate", "{}"],
  "docs.context.available-values": ["--available-values", "{}"],
  "registry.source.preview": ["theme"],
  "registry.source.apply": ["theme", "--apply", "0".repeat(64)],
  "docs.doctor": [],
  "docs.build.isolated": ["--isolated"],
  "docs.prepare-web": [],
  "template.registry.list": [],
  "template.registry.preview": ["template", "@docs-sdk-dev/core", "tutorial", "copy"],
  "template.registry.apply": [
    "template",
    "@docs-sdk-dev/core",
    "tutorial",
    "copy",
    "--apply",
    "0".repeat(64),
  ],
  "module.publish": ["publish"],
  "docs.diff.page": ['{"against":"dist/previous","section":"artifacts"}'],
  "docs.migrate.page": ['{"from":"fumadocs","section":"files"}'],
  "docs.migrate.file": [
    '{"from":"fumadocs","path":"index.md","expectedPlan":"' + "0".repeat(64) + '"}',
  ],
  "content.replace": ["{}"],
  "block.inspect": ["inspect", "{}"],
  "block.read": ["read", "{}"],
  "block.preview": ["preview", "{}"],
  "block.apply": ["apply", "{}"],
  "content.upgrade.preview": ["preview", "{}"],
  "content.upgrade.apply": ["apply", "{}"],
  "template.artifacts": ["plan", "1", "2"],
  "fragment.preview": ["preview", "{}"],
  "fragment.apply": ["apply", "{}"],
  "navigation.preview": ["preview", "{}"],
  "navigation.apply": ["apply", "{}"],
  "content.mdx.inspect": ['{"file":"content/pages/a.mdx"}'],
  "sources.inspect": ["inspect"],
  "sources.sync": ["sync", "museum"],
  "sources.restore": ["restore", "museum"],
  "content.mdx.apply": ["{}"],
  "content.mdx.preview": ["content/pages/a.mdx"],
  "docs.build": [],
  "docs.deploy.prepare": ["static"],
  "docs.deploy.verify": ["verify", "static"],
  "docs.verify": [],
  "docs.diff": ["dist/previous"],
  "docs.history": [],
  "docs.rollback": ["old", "current"],
  "docs.diagnostics": [],
  "docs.validate": [],
  "template.inspect": ["inspect", "components"],
  "template.inspect.page": ['{"binding":"components"}'],
  "template.plan": ["{}"],
  "template.read": ['{"target":"configuration","side":"after"}'],
  "template.inputs": ["plan", "1", "2"],
  "template.preview": ["plan", "1", "2"],
  "template.apply": ["plan"],
  "docs.projection.catalog": ["0".repeat(64)],
  "docs.projections": ['{"identity":{"scope":"guide","id":"overview"}}'],
  "docs.read.chunk": ['{"identity":{"scope":"guide","id":"overview"}}'],
  "docs.read": ['{"scope":"guide","id":"overview"}', "body"],
  "semantic.entity": ["document:guide/overview"],
  "semantic.entities": [],
  "semantic.relations": ["document:guide/overview"],
  "semantic.trace": ["document:guide/overview", "{}"],
  "docs.context": ["query"],
  "docs.search": ["query"],
  "docs.eval": [],
  "docs.review": ["--against", "dist/previous", "--baseline-pin", "0".repeat(64)],
  "docs.impact": ["--files"],
  "docs.impact.page": ['{"section":"documents"}'],
  "contracts.check": ["--changed"],
  "contracts.check.page": ['{"limit":1}'],
  "docs.derivations": ["--dimension", "language", "--context", '{"language":"fr"}'],
  "docs.derivations.page": ['{"context":{"language":"fr"},"limit":1}'],
  "docs.derivations.plan": ["plan", "--source-review", "confirmed-source-receipt"],
  "docs.derivations.confirm": ["confirm", "review"],
  "docs.derivations.migrate": ["migrate", "dist/legacy"],
  "docs.migrate": ["fumadocs"],
  "docs.migrate.apply": ["fumadocs", "--write"],
}

test("every command in the table parses to the operation it names, and every operation has a command", () => {
  const ids = new Set(operations.map((operation) => operation.id))
  for (const command of commands) {
    assert.ok(ids.has(command.operation), `${command.name} names a registered operation`)
    assert.equal(
      parseCommand(
        command.name,
        (samples[command.name + ":" + command.operation] ?? samples[command.operation])!,
      )?.operation,
      command.operation,
      `docs ${command.name} ${command.arguments}`,
    )
  }
  assert.deepEqual(
    [...ids].filter((id) => !commands.some((command) => command.operation === id)),
    [],
  )
  assert.deepEqual(parseCommand("mdx", ["content/pages/a.mdx", "--no-project-code"]), {
    operation: "content.mdx.preview",
    input: { file: "content/pages/a.mdx" },
  })
  assert.deepEqual(parseCommand("history", ['{"limit":1}']), {
    operation: "docs.history",
    input: { limit: 1 },
  })
  assert.equal(parseCommand("nope", []), null)
  assert.ok(
    utilityCommands.every((command) => !commands.some((other) => other.name === command.name)),
  )
})

test("workflow options reject duplicates and missing values before executing the operation", () => {
  assert.throws(() => parseCommand("new", ["guide/start", "--title", "--kind", "mdx"]))
  assert.throws(() => parseCommand("fix", ["--apply", "first", "--apply", "second"]))
  assert.throws(() => parseCommand("registry", ["list", "--package", "brand", "extra"]))
  assert.throws(() => parseCommand("verify", ["--against", "first", "--against=second"]))
  assert.throws(() => parseCommand("search", ["router", "--limit"]))
  assert.throws(() => parseCommand("trace", ["document:guide/start", "--unknown"]))
  assert.throws(() => parseCommand("diff", ["dist/previous", "unexpected"]))
  assert.deepEqual(parseCommand("prepare-web", ["--private-output=private/site"]), {
    operation: "docs.prepare-web",
    input: { privateOutput: "private/site" },
  })
  assert.deepEqual(parseCommand("search", ["--limit=4", "router", '{"locale":"en"}']), {
    operation: "docs.search",
    input: { query: "router", context: { locale: "en" }, limit: 4 },
  })
  assert.deepEqual(
    parseCommand("derivations", ["--document=guide/intro", "--document", "guide/use"]),
    {
      operation: "docs.derivations",
      input: { document: ["guide/intro", "guide/use"] },
    },
  )
  assert.deepEqual(parseCommand("eval", ["test-cases.json", "--fix", "--threshold", "0.8"]), {
    operation: "docs.eval",
    input: { dataset: "test-cases.json", suggestions: true, threshold: 0.8 },
  })
})

test("the site's CLI reference is generated from the table and the registry", async () => {
  // Compiled from the collection itself, so the check does not depend on a prior build.
  const read = async (path: string) => {
    const text = await readFile(path, "utf8")
    return { text, revision: "r" }
  }
  const compiler = createCompiler(read)
  const cli = cliReference()
  const sourceDirectory = "packages/cli/src"
  const files = (await readdir(sourceDirectory))
    .filter((file) => file.startsWith("operations-") && file.endsWith(".ts"))
    .map((file) => sourceDirectory + "/" + file)
  const documents = [
    ...(await compiler.collection(cli, await readCollection(cli, read, files), {
      definitionRevision: "d",
    })),
    ...(await compiler.collection(cliCommands, await readCollection(cliCommands, read), {
      definitionRevision: "d",
    })),
  ]
  const page = (id: string) =>
    documentMarkdown(documents.find((document) => document.identity.id === id)!)
  assert.match(
    page("docs-search"),
    /docs search <query> \[context-json\] \[--limit <count>\] \[--cursor <cursor>\]\ndocs op docs\.search '<json>'/,
  )
  assert.match(page("docs-search"), /As an MCP tool: `docs_search`\./)
  assert.match(page("docs-search"), /\| `query` \| string \| Yes \|/)
  assert.match(page("docs-build"), /For MCP, use `--advanced --allow read,write`\./)
  assert.match(
    page("docs-read"),
    /document:\\<scope>\/\\<id> is read as/,
    "placeholders in descriptions are escaped, not dropped as HTML",
  )
  const html = documents
    .find((document) => document.identity.id === "docs-read")!
    .sections.find((section) => section.id === "input")!.artifacts[0]!.html
  assert.match(html, /document:&#x3C;scope>\/&#x3C;id> is read as/)
  for (const command of [...commands, ...utilityCommands])
    assert.ok(
      page("commands").includes(
        `\`docs ${[command.name, command.arguments.replaceAll("|", "\\|")].filter(Boolean).join(" ")}\``,
      ),
      command.name,
    )
  const entity = documents
    .find((document) => document.identity.id === "docs-search")!
    .entities?.find((item) => item.id === "operation:cli/docs.search")
  const provenance = entity!.provenance[0]!
  assert.equal(provenance.source, "packages/cli/src/operations-retrieval.ts")
  const declared = (await readFile(provenance.source, "utf8")).split("\n")
  assert.match(
    declared[provenance.range!.start]!,
    /id: "docs\.search"/,
    "the entity cites the lines that declare it",
  )
})

test("trace accepts a step limit with or without an edition", () => {
  const id = "component:components/button"
  assert.deepEqual(parseCommand("trace", [id, "--include-editions", "--max-steps", "4"]), {
    operation: "semantic.trace",
    input: { id, context: {}, includeEditions: true, maxSteps: 4 },
  })
  assert.deepEqual(parseCommand("trace", [id, "--max-steps", "10"]), {
    operation: "semantic.trace",
    input: { id, context: {}, maxSteps: 10 },
  })
  assert.deepEqual(parseCommand("trace", [id, '{"locale":"en"}', "--max-steps", "2"]), {
    operation: "semantic.trace",
    input: { id, context: { locale: "en" }, maxSteps: 2 },
  })
})

test("official and qualified template shorthands use the existing review and pin operations", () => {
  assert.deepEqual(parseCommand("add", ["template", "component"]), {
    operation: "template.registry.preview",
    input: { package: "@docs-sdk-dev/core", name: "component", mode: "copy" },
  })
  assert.deepEqual(
    parseCommand("add", ["template", "@acme/docs/faq", "package", "--apply", "review"]),
    parseCommand("add", ["template", "@acme/docs", "faq", "package", "--apply", "review"]),
  )
  assert.throws(() => parseCommand("add", ["template", "faq", "--apply"]))
})

test("review and impact reject unknown, duplicate and incomplete arguments", () => {
  for (const command of ["review", "impact"]) {
    for (const args of [
      ["--aginst", "dist"],
      ["--against"],
      ["--against", "one", "--against", "two"],
      ["--format", "yaml"],
      ["stray"],
    ])
      assert.throws(() => parseCommand(command, args), Error, command + " " + args.join(" "))
  }
  assert.deepEqual(
    parseCommand("review", [
      "--against",
      "base",
      "--baseline-pin",
      review,
      "--gate",
      "strict",
      "--format=markdown",
    ]),
    {
      operation: "docs.review",
      input: { against: "base", baselinePin: review, gate: "strict" },
    },
  )
  assert.deepEqual(parseCommand("impact", ["--files", "--expected-snapshot", review]), {
    operation: "docs.impact",
    input: { mode: "files", expectedSnapshot: review },
  })
})

test("workflow commands reject extra arguments, duplicate flags and missing values", () => {
  for (const [command, args] of [
    ["check", ["--unknown"]],
    ["check", ["--changed", "--changed"]],
    ["build", ["--ssr", "--ssr"]],
    ["build", ["--expected-snapshot", "--profile"]],
    ["validate", ["typo"]],
    ["diagnostics", ["--unexpected"]],
    ["deploy", ["static", "--revision", "--hybrid"]],
    ["sources", ["inspect", "unexpected"]],
    ["sources", ["sync"]],
    ["sources", ["restore", "source", "unexpected"]],
    ["module", ["publish", "--expected-snapshot"]],
    ["preview", ["plan", "1.5"]],
    ["migrate", ["fumadocs", "--preview", "--preview"]],
    ["migrate", ["fumadocs", "--scope", "--preview"]],
    ["migrate", ["fumadocs", "source", "unexpected"]],
  ] as const)
    assert.throws(() => parseCommand(command, args), command + " " + args.join(" "))
})

test("aliases accept inline option values and keep strict duplicate checks", () => {
  assert.deepEqual(parseCommand("add", ["--registry=https://example.test/r/registry.json"]), {
    operation: "registry.list",
    input: { registry: "https://example.test/r/registry.json" },
  })
  assert.deepEqual(parseCommand("add", ["source", "helper", "--mode=copy", "--apply=token"]), {
    operation: "registry.apply",
    input: { name: "helper", package: "@docs-sdk-dev/site", mode: "copy", review: "token" },
  })
  assert.deepEqual(parseCommand("context", ["--changed", "--base=main"]), {
    operation: "contracts.check",
    input: { changed: true, base: "main" },
  })
  assert.throws(() => parseCommand("derivations", ["--require-current", "--require-current"]))
  assert.throws(() => parseCommand("add", ["template", "starter", "--apply=A", "--apply=B"]))
})

test("starter and migration options honor the literal argument separator", () => {
  for (const landing of ["mark", "poster", "index"]) {
    assert.equal(starterArgs(["handbook", "--landing", landing]).landing, landing)
  }
  assert.throws(() => starterArgs(["--landing=unknown"]), /--landing/)
  assert.throws(() => starterArgs(["--landing=index", "--landing=mark"]), /Unexpected option/)
  assert.deepEqual(starterArgs(["--framework=react", "--", "--workspace"]), {
    target: "--workspace",
    framework: "react",
  })
  assert.throws(() => starterArgs(["--renderer=react", "--renderer", "solid"]), /Unexpected option/)
  assert.deepEqual(parseCommand("migrate", ["vitepress", "--", "--write"]), {
    operation: "docs.migrate",
    input: { from: "vitepress", source: "--write" },
  })
  assert.deepEqual(parseCommand("migrate", ["vitepress", "--write=destination"]), {
    operation: "docs.migrate.apply",
    input: { from: "vitepress", target: "destination" },
  })
})

test("type generation dispatch and the command decoder agree on literal arguments", () => {
  assert.deepEqual(decodeTypegen(["--", "--project"]), {
    project: false,
    directory: "--project",
    pin: undefined,
  })
  assert.deepEqual(decodeTypegen(["--project", "--no-project-code"]), { project: true })
  assert.deepEqual(parseCommand("typegen", ["--project"]), {
    operation: "docs.project-types",
  })
  assert.throws(() => decodeTypegen(["--project", "--pin", review]))
  assert.throws(() => decodeTypegen(["--project", "--project"]))
  assert.throws(() => parseCommand("sync", ["--unexpected"]))
  assert.throws(() => parseCommand("audit", ["--site", "--site"]))
})
