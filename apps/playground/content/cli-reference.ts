import ts from "typescript"
import { inlineSource } from "@docs-sdk-dev/core/sources"
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { markdown, type EntityInput, type JsonSchema } from "@docs-sdk-dev/core"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import { commands, operations, toolName, utilityCommands } from "@docs-sdk-dev/cli"

/**
 * The CLI reference: one page per operation, generated from the operation registry and the command table the
 * installed CLI runs, so the reference cannot describe a command or input that does not exist. Each page is derived
 * from an `operation:` entity that cites the lines declaring it.
 */
const registry = "packages/cli/src/operations.ts"
const table = "packages/cli/src/commands.ts"

type Operation = (typeof operations)[number]
interface CliData {
  operation: Operation
  entity: string
  source: string
  commands: string[]
}

// Descriptions mention placeholders such as <scope>; escape them so Markdown does not read them as HTML.
const cell = (text: string) =>
  text.replaceAll("<", "\\<").replaceAll("|", "\\|").replaceAll("\n", " ")
// Only a oneOf with one required field per branch and no other constraints
// means that the caller must supply exactly one of the listed fields.
function alternatives(schema: JsonSchema) {
  const branches = schema.oneOf ?? []
  return branches.every(
    (branch) => Object.keys(branch).length === 1 && branch.required?.length === 1,
  )
    ? branches.map((branch) => branch.required![0]!)
    : []
}
function fields(schema: JsonSchema, prefix = ""): string[] {
  const choices = alternatives(schema)
  const required = new Set(schema.required ?? [])
  return Object.entries(schema.properties ?? {}).flatMap(([name, property]) => {
    const type = property.enum
      ? property.enum.map((value) => JSON.stringify(value)).join(" \\| ")
      : Array.isArray(property.type)
        ? property.type.join(" \\| ")
        : (property.type ?? "any")
    const requirement = required.has(name) ? "Yes" : choices.includes(name) ? "One of" : "No"
    const row = `| \`${prefix}${name}\` | ${type} | ${requirement} | ${cell(property.description ?? "")} |`
    return [
      row,
      ...(property.type === "object" && property.properties
        ? fields(property, `${prefix}${name}.`)
        : []),
    ]
  })
}

const page = defineTemplate<CliData>({
  id: "cli-operation",
  source: "content/cli-reference.ts",
  sections: [
    {
      id: "overview",
      required: true,
      build: ({ data: { operation, entity, source } }) => ({
        ...markdown(
          `${operation.summary}\n\nEffect \`${operation.effect}\`, changes ${
            operation.changes.length
              ? operation.changes.map((state) => `\`${state}\``).join(" and ")
              : "nothing"
          }, ${operation.idempotent ? "safe" : "not safe"} to repeat. Version ${operation.version}. Reads ${operation.reads?.join(", ") ?? "undeclared"}.${operation.effect === "write" ? " An MCP server offers it only when started with `--advanced --allow read,write`." : ""}`,
          source,
        ),
        derivedFrom: [entity],
      }),
    },
    {
      id: "usage",
      title: "Usage",
      required: true,
      build: ({ data: { operation, commands: lines, entity } }) => ({
        ...markdown(
          [
            "```sh",
            ...lines.map((line) => `docs ${line}`),
            `docs op ${operation.id} '<json>'`,
            "```",
            "",
            `As an MCP tool: \`${toolName(operation.id)}\`.`,
          ].join("\n"),
          table,
        ),
        derivedFrom: [entity],
      }),
    },
    {
      id: "input",
      title: "Input",
      required: true,
      build: ({ data: { operation, entity, source } }) => {
        const rows = fields(operation.input)
        const required = operation.input.required ?? []
        const choices = alternatives(operation.input)
        const names = (keys: readonly string[]) => keys.map((name) => "`" + name + "`")
        const summary = required.length
          ? `\`${operation.id}\` takes a JSON object as input. It requires ${names(required).join(", ")}.`
          : choices.length
            ? `The JSON input to \`${operation.id}\` can take different forms.`
            : `The JSON input for \`${operation.id}\` accepts the following fields.`
        return {
          ...markdown(
            rows.length
              ? [
                  summary,
                  ...(choices.length
                    ? [`Supply exactly one of ${names(choices).join(" or ")}.`]
                    : []),
                  "",
                  "| Field | Type | Required | Description |",
                  "| --- | --- | --- | --- |",
                  ...rows,
                ].join("\n")
              : "No input.",
            source,
          ),
          derivedFrom: [entity],
        }
      },
    },
  ],
})

function describeDeclarations(source: string, text: string, revision: string) {
  const file = ts.createSourceFile(source, text, ts.ScriptTarget.Latest, true)
  const locations: {
    id: string
    prefix: boolean
    source: string
    revision: string
    range: { start: number; end: number }
  }[] = []
  function record(
    literal: ts.StringLiteral,
    prefix: boolean,
    property: ts.PropertyAssignment,
    end: number,
  ) {
    locations.push({
      id: literal.text,
      prefix,
      source,
      revision,
      range: {
        start: file.getLineAndCharacterOfPosition(property.getStart(file)).line,
        end: file.getLineAndCharacterOfPosition(end).line + 1,
      },
    })
  }
  function propertyNamed(node: ts.ObjectLiteralExpression, name: string) {
    return node.properties.find(
      (property): property is ts.PropertyAssignment =>
        ts.isPropertyAssignment(property) &&
        ts.isIdentifier(property.name) &&
        property.name.text === name,
    )
  }
  function visit(node: ts.Node) {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "defineOperation"
    ) {
      const [definition] = node.arguments
      if (!definition || !ts.isObjectLiteralExpression(definition)) return
      const property = propertyNamed(definition, "id")
      if (!property) return
      const value = property.initializer
      const prefix =
        ts.isBinaryExpression(value) && value.operatorToken.kind === ts.SyntaxKind.PlusToken
      const literal = prefix ? value.left : value
      if (ts.isStringLiteral(literal)) record(literal, prefix, property, node.end)
      return
    }
    // Mapped operations can declare their IDs in the table that supplies the handler arguments.
    if (ts.isObjectLiteralExpression(node) && propertyNamed(node, "action")) {
      const property = propertyNamed(node, "id")
      if (property && ts.isStringLiteral(property.initializer))
        record(property.initializer, false, property, node.end)
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return locations
}

export function cliReference() {
  return defineCollection({
    id: "cli",
    scope: "cli",
    template: page,
    source: registry,
    from: inlineSource(async ({ read, glob }) => {
      const files = glob("packages/cli/src/operations-*.ts")
      const declarations = (
        await Promise.all(
          files.map(async (source) => {
            const { text, revision } = await read(source)
            return describeDeclarations(source, text, revision)
          }),
        )
      ).flat()
      return operations.map((operation) => {
        const location =
          declarations.find(({ id, prefix }) => !prefix && id === operation.id) ??
          declarations
            .filter(({ id, prefix }) => prefix && operation.id.startsWith(id))
            .sort((left, right) => right.id.length - left.id.length)[0]
        if (!location) throw new Error("Missing source declaration for " + operation.id)
        const { source, revision, range } = location
        const entity = `operation:cli/${operation.id}`
        const entities: EntityInput[] = [
          {
            id: entity,
            type: "operation",
            data: {
              effect: operation.effect,
              reads: operation.reads,
              changes: operation.changes,
              idempotent: operation.idempotent,
              version: operation.version,
              mcpTool: toolName(operation.id),
              input: operation.input,
            },
            provenance: [
              {
                source,
                revision,
                symbol: operation.id,
                range,
              },
            ],
          },
        ]
        return {
          id: operation.id.replaceAll(".", "-"),
          title: operation.id,
          description: operation.summary,
          source,
          entities,
          sections: { input: { title: operation.id + " input" } },
          data: {
            operation,
            entity,
            source,
            commands: commands
              .filter((command) => command.operation === operation.id)
              .map((command) => [command.name, command.arguments].filter(Boolean).join(" ")),
          },
        }
      })
    }),
  })
}

const commandList = defineTemplate<Record<string, never>>({
  id: "cli-commands",
  source: "content/cli-reference.ts",
  sections: [
    {
      id: "body",
      required: true,
      build: () => {
        const usage = (command: { name: string; arguments: string }) =>
          `\`docs ${[command.name, command.arguments.replaceAll("|", "\\|")].filter(Boolean).join(" ")}\``
        return markdown(
          [
            "Every command runs one operation, and `docs op <id> '<input-json>'` runs any of them by ID. Add `--root <dir>` " +
              "to name the project when the working directory cannot be set.",
            "",
            "| Command | Runs |",
            "| --- | --- |",
            ...commands.map(
              (command) =>
                `| ${usage(command)} | [${command.operation}](/cli/${command.operation.replaceAll(".", "-")}/) |`,
            ),
            ...utilityCommands.map((command) => `| ${usage(command)} | ${cell(command.summary)} |`),
          ].join("\n"),
          table,
        )
      },
    },
  ],
})

/** The commands page: every `docs` command and what it runs. */
export const cliCommands = defineCollection({
  id: "cli-commands",
  scope: "cli",
  template: commandList,
  source: table,
  from: inlineSource(() => [
    {
      id: "commands",
      title: "Commands",
      description:
        "Every docs command, the operation it runs, and the commands that serve operations to agents.",
      data: {},
    },
  ]),
})
