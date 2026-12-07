import type { HostOperation } from "./operations-contracts.js"
import { defineOperation, type JsonSchema } from "@docs-sdk-dev/core"
import type { MigrationSection } from "./migrate.js"
import { migrationFrameworks } from "./framework-migration.js"

import { text, sourceLine, offset, sha256, chunkByteLimit, paths } from "./operations-schemas.js"
import { type Host } from "./operations-contracts.js"

const migrationSource = {
  from: { enum: [...migrationFrameworks], description: "The system to migrate from." },
  source: {
    ...text,
    description:
      "Project-relative content folder. Defaults to the selected framework’s content directory.",
  },
  sourceBasePath: {
    ...text,
    description:
      "Original URL prefix. Docusaurus and Fumadocs default to the selected scope. Other frameworks default to the site root.",
  },
  scope: { ...text, description: "Docs SDK scope for the migrated pages. Default docs." },
  i18n: {
    type: "object",
    required: ["languages", "defaultLanguage"],
    additionalProperties: false,
    description:
      "Fumadocs i18n as defineI18n declares it. Pages become locale editions, and the plan proposes values-style URLs (/fr/docs/page/) in config.",
    properties: {
      languages: {
        type: "array",
        items: text,
        description: 'Language tags, such as ["en", "fr"].',
      },
      defaultLanguage: text,
      parser: {
        enum: ["dot", "dir"],
        description: '"dot" (default): page.fr.mdx files. "dir": one folder per language.',
      },
      hideLocale: {
        enum: ["always", "default-locale", "never"],
        description: "Which Fumadocs URLs omit the language prefix. Default never.",
      },
    },
  },
} satisfies Record<string, JsonSchema>

const migrationRows = {
  pages: {
    type: "object",
    required: [
      "scope",
      "id",
      "title",
      "file",
      "bodyLine",
      "oldUrl",
      "route",
      "group",
      "constructs",
    ],
    properties: {
      scope: text,
      id: text,
      title: { type: "string" },
      description: { type: "string" },
      file: text,
      bodyLine: sourceLine,
      oldUrl: text,
      route: text,
      locale: text,
      group: { type: "string" },
      constructs: {
        type: "array",
        items: {
          type: "object",
          required: ["kind", "name", "supported"],
          properties: {
            kind: { enum: ["jsx", "esm", "expression"] },
            name: { type: "string" },
            line: sourceLine,
            endLine: sourceLine,
            supported: { type: "boolean" },
          },
        },
      },
    },
  },
  diagnostics: {
    type: "object",
    required: ["code", "severity", "source", "message"],
    properties: {
      code: text,
      severity: { enum: ["error", "warning", "info"] },
      source: text,
      line: sourceLine,
      message: text,
      fix: {
        type: "object",
        required: ["line", "from", "to"],
        properties: {
          line: sourceLine,
          from: { type: "string" },
          to: { type: "string" },
          range: {
            type: "object",
            required: ["start", "end"],
            properties: { start: offset, end: offset },
          },
        },
      },
    },
  },
  redirects: { type: "object", required: ["from", "to"], properties: { from: text, to: text } },
  skipped: {
    type: "object",
    required: ["file", "reason"],
    properties: { file: text, reason: text },
  },
  files: {
    type: "object",
    required: ["path", "bytes", "sha256"],
    properties: { path: text, bytes: offset, sha256 },
  },
} satisfies Record<MigrationSection, JsonSchema>

const migrationSummary: JsonSchema = {
  type: "object",
  required: ["pages", "ready", "needsWork", "errors", "warnings"],
  properties: { pages: offset, ready: offset, needsWork: offset, errors: offset, warnings: offset },
}

const migrationOutputFields = {
  target: text,
  sourceBasePath: text,
  planRevision: sha256,
  redirects: { type: "array", items: migrationRows.redirects },
  skipped: { type: "array", items: migrationRows.skipped },
} satisfies Record<string, JsonSchema>

export const migrationOperations: readonly HostOperation[] = [
  defineOperation({
    id: "docs.migrate",
    version: 1,
    reads: ["sources"],
    projectCode: "none",
    summary:
      "Compile another documentation system's content into a Docs SDK migration plan: pages with IDs, routes and order, redirects for changed URLs, and located diagnostics for what does not carry over. Writes nothing.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      required: ["from"],
      additionalProperties: false,
      properties: {
        ...migrationSource,
        includeContent: {
          type: "boolean",
          description: "Include the exact candidate text of each output file.",
        },
      },
    },
    output: {
      type: "object",
      required: [
        "from",
        "source",
        "target",
        "summary",
        "pages",
        "redirects",
        "diagnostics",
        "planRevision",
        "skipped",
        "files",
      ],
      properties: {
        ...migrationOutputFields,
        from: { enum: [...migrationFrameworks] },
        source: text,
        summary: migrationSummary,
        config: {
          type: "object",
          description:
            "With i18n: the dimensions, editions and urls settings that keep the Fumadocs language URLs.",
        },
        pages: { type: "array", items: migrationRows.pages },
        diagnostics: { type: "array", items: migrationRows.diagnostics },
        files: {
          type: "array",
          items: {
            ...migrationRows.files,
            properties: { ...migrationRows.files.properties, text: { type: "string" } },
          },
        },
      },
    },
    run: async (
      input: Parameters<typeof import("./migrate.js").migrateDocumentation>[1],
      { root }: Host,
    ) => (await import("./migrate.js")).migrateDocumentation(root, input),
  }),
  defineOperation({
    id: "docs.migrate.page",
    version: 1,
    reads: ["sources"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Review one section of a Fumadocs migration in pages. Pass the returned planRevision as expectedPlan when continuing or changing sections.",
    input: {
      type: "object",
      required: ["from", "section"],
      additionalProperties: false,
      dependentRequired: { offset: ["expectedPlan"] },
      properties: {
        ...migrationSource,
        section: { enum: Object.keys(migrationRows) },
        offset,
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 100,
          description: "Rows per page. Default 25.",
        },
        expectedPlan: {
          ...sha256,
          description: "Pin the migration plan revision returned by the first read.",
        },
      },
    },
    output: {
      type: "object",
      required: ["planRevision", "target", "summary", "section", "total", "items"],
      properties: {
        planRevision: sha256,
        target: text,
        sourceBasePath: text,
        section: { enum: Object.keys(migrationRows) },
        total: offset,
        nextOffset: sourceLine,
        summary: migrationSummary,
        items: { type: "array" },
      },
      oneOf: Object.entries(migrationRows).map(([section, items]) => ({
        properties: { section: { enum: [section] }, items: { type: "array", items } },
      })),
    },
    run: async (
      input: Parameters<typeof import("./migrate.js").migrationPage>[1],
      { root }: Host,
    ) => (await import("./migrate.js")).migrationPage(root, input),
  }),
  defineOperation({
    id: "docs.migrate.file",
    version: 1,
    reads: ["sources"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Read one candidate file from a pinned migration plan in bounded UTF-8 chunks. Repeat the same request with nextCursor and concatenate the text.",
    input: {
      type: "object",
      required: ["from", "path", "expectedPlan"],
      additionalProperties: false,
      properties: {
        ...migrationSource,
        path: {
          ...text,
          description:
            "Candidate path relative to the target folder, as returned in the files section of the plan.",
        },
        expectedPlan: {
          ...sha256,
          description: "Migration plan revision from the reviewed file list.",
        },
        maxBytes: {
          ...chunkByteLimit,
          description: "Maximum UTF-8 bytes of text per response. Default 8192.",
        },
        cursor: text,
      },
    },
    output: {
      type: "object",
      required: ["target", "planRevision", "file", "text"],
      properties: {
        target: text,
        planRevision: sha256,
        file: migrationRows.files,
        text: { type: "string" },
        nextCursor: text,
      },
    },
    run: async (
      input: Parameters<typeof import("./migrate.js").migrationFile>[1],
      { root }: Host,
    ) => (await import("./migrate.js")).migrationFile(root, input),
  }),
  defineOperation({
    id: "docs.migrate.apply",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    summary:
      "Write reviewed pages, metadata and redirects to a new folder atomically. Pass expectedPlan to require the reviewed bytes and recognize an identical retry.",
    effect: "write",
    changes: ["sources", "host-state"],
    idempotent: true,
    input: {
      type: "object",
      required: ["from"],
      additionalProperties: false,
      properties: {
        ...migrationSource,
        revert: {
          type: "boolean",
          description:
            "Move unmodified output of the reviewed plan out of the project content tree.",
        },
        expectedPlan: {
          type: "string",
          pattern: "^[0-9a-f]{64}$",
          description: "Revision returned by the reviewed migration plan.",
        },
        target: {
          ...text,
          description:
            "The folder to create, content/pages/<scope> (the default). It must not exist.",
        },
      },
    },
    output: {
      type: "object",
      required: ["status", "target", "planRevision", "written", "skipped", "redirects", "next"],
      properties: {
        ...migrationOutputFields,
        status: { enum: ["applied", "already-current", "reverted"] },
        written: paths,
        next: text,
      },
    },
    run: async (
      input: Parameters<typeof import("./migrate.js").applyMigration>[1],
      { root }: Host,
    ) => (await import("./migrate.js")).applyMigration(root, input),
  }),
]
