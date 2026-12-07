import type { HostOperation } from "./operations-contracts.js"
import { defineOperation, type JsonSchema } from "@docs-sdk-dev/core"

import { text, offset, sourceWriteResult, sha256, context, paths } from "./operations-schemas.js"
import { type Host } from "./operations-contracts.js"

const blockPath: JsonSchema = {
  type: "array",
  items: { type: ["string", "integer"], minimum: 0 },
  description: "Object keys and array indices relative to the block.",
}

const blockAddress = {
  blockId: text,
  blockIndex: {
    type: "integer",
    minimum: 0,
    description: "Position in the inspected source. Requires expectedSourceRevision.",
  },
  expectedSourceRevision: text,
} satisfies Record<string, JsonSchema>

const blockSelector = {
  oneOf: [{ required: ["blockId"] }, { required: ["blockIndex"] }],
  dependentRequired: { blockIndex: ["expectedSourceRevision"] },
}

const reviewedSource = {
  file: text,
  snapshot: text,
  sourceRevision: text,
  candidateRevision: text,
  review: sha256,
}

const mdxElements: JsonSchema = {
  type: "array",
  items: {
    type: "object",
    required: ["component", "offset", "attributes"],
    properties: {
      component: { type: "string" },
      offset,
      attributes: {
        type: "array",
        items: {
          type: "object",
          required: ["name", "value", "start", "end"],
          properties: {
            name: text,
            value: { type: "string" },
            start: offset,
            end: offset,
          },
        },
      },
    },
  },
}

const mdxAttributeEdit: JsonSchema = {
  type: "object",
  required: ["type", "offset", "component", "name", "expected", "value"],
  additionalProperties: false,
  properties: {
    type: { enum: ["mdx.attribute"] },
    offset,
    component: text,
    name: text,
    expected: { type: ["string", "null"] },
    value: { type: ["string", "null"] },
  },
}

export const sourceEditingOperations: readonly HostOperation[] = [
  defineOperation({
    id: "block.inspect",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Locate authored blocks and nested paths in local Markdown or native JSON with exact UTF-16 source ranges. Pin subsequent pages to sourceRevision.",
    input: {
      type: "object",
      required: ["file"],
      additionalProperties: false,
      properties: {
        file: text,
        offset: { type: "integer", minimum: 0 },
        limit: { type: "integer", minimum: 1, maximum: 100 },
        expectedSourceRevision: text,
      },
    },
    output: {
      type: "object",
      required: ["file", "sourceRevision", "total", "blocks"],
      properties: {
        file: text,
        sourceRevision: text,
        total: { type: "integer", minimum: 0 },
        nextOffset: { type: "integer", minimum: 1 },
        blocks: {
          type: "array",
          items: {
            type: "object",
            oneOf: blockSelector.oneOf,
            required: ["type", "path", "start", "end"],
            properties: {
              blockId: text,
              blockIndex: blockAddress.blockIndex,
              type: text,
              path: blockPath,
              start: { type: "integer", minimum: 0 },
              end: { type: "integer", minimum: 1 },
            },
          },
        },
      },
    },
    run: async (
      input: Parameters<typeof import("./block-edit.js").inspectBlocks>[1],
      { root }: Host,
    ) => (await import("./block-edit.js")).inspectBlocks(root, input),
  }),
  defineOperation({
    id: "block.read",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Read the exact authored Markdown block or native JSON value before editing. Repeat the selector with nextCursor to concatenate bounded UTF-8 chunks.",
    input: {
      type: "object",
      ...blockSelector,
      required: ["file"],
      additionalProperties: false,
      properties: {
        file: text,
        ...blockAddress,
        path: blockPath,
        cursor: text,
        maxBytes: { type: "integer", minimum: 4, maximum: 65536 },
      },
    },
    output: {
      type: "object",
      required: ["file", "sourceRevision", "start", "end", "text"],
      properties: {
        file: text,
        sourceRevision: text,
        start: { type: "integer", minimum: 0 },
        end: { type: "integer", minimum: 0 },
        text: { type: "string" },
        nextCursor: text,
      },
    },
    run: async (input: Parameters<typeof import("./block-edit.js").readBlock>[1], { root }: Host) =>
      (await import("./block-edit.js")).readBlock(root, input),
  }),
  defineOperation({
    id: "block.preview",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Preview exact source bytes for a block by revision-pinned position in local Markdown or native JSON. JSON also accepts block IDs.",
    input: {
      type: "object",
      ...blockSelector,
      required: ["file", "replacement"],
      additionalProperties: false,
      properties: { file: text, ...blockAddress, path: blockPath, replacement: text },
    },
    output: {
      type: "object",
      required: [
        "file",
        "before",
        "replacement",
        "snapshot",
        "sourceRevision",
        "candidateRevision",
      ],
      oneOf: blockSelector.oneOf,
      properties: {
        ...reviewedSource,
        blockId: text,
        blockIndex: { type: "integer", minimum: 0 },
        path: blockPath,
        before: { type: "string" },
        replacement: text,
      },
    },
    run: async (
      input: Parameters<typeof import("./block-edit.js").previewBlock>[1],
      { root }: Host,
    ) => (await import("./block-edit.js")).previewBlock(root, input),
  }),
  defineOperation({
    id: "block.apply",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "write",
    changes: ["sources"],
    idempotent: true,
    summary:
      "Apply a reviewed Markdown or native JSON block replacement under the project source lock.",
    input: {
      type: "object",
      ...blockSelector,
      required: ["file", "replacement", "expectedSnapshot", "candidateRevision"],
      additionalProperties: false,
      properties: {
        file: text,
        ...blockAddress,
        path: blockPath,
        replacement: text,
        expectedSnapshot: text,
        candidateRevision: text,
        review: sha256,
      },
    },
    output: sourceWriteResult,
    run: async (
      input: Parameters<typeof import("./block-edit.js").applyBlock>[1],
      { root }: Host,
    ) => (await import("./block-edit.js")).applyBlock(root, input),
  }),
  defineOperation({
    id: "content.replace",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "write",
    changes: ["sources"],
    idempotent: true,
    summary:
      "Replace a locally owned native JSON document with reviewed UTF-8 text. Supply SHA-256 digests of the original and candidate bytes.",
    input: {
      type: "object",
      required: ["file", "candidate", "expectedSourceRevision", "candidateRevision"],
      additionalProperties: false,
      properties: {
        file: text,
        candidate: text,
        expectedSourceRevision: text,
        candidateRevision: text,
      },
    },
    output: sourceWriteResult,
    run: async (
      input: Parameters<typeof import("./block-edit.js").replaceContentJson>[1],
      { root }: Host,
    ) => (await import("./block-edit.js")).replaceContentJson(root, input),
  }),
  defineOperation({
    id: "content.upgrade.preview",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Review the built-in native JSON v2 upgrade, including its source and candidate digests. Pass includeCandidate false to omit the complete candidate text.",
    input: {
      type: "object",
      required: ["file"],
      additionalProperties: false,
      properties: {
        file: text,
        includeCandidate: { type: "boolean" },
      },
    },
    output: {
      type: "object",
      required: [
        "file",
        "sourceVersion",
        "candidateVersion",
        "sourceRevision",
        "candidateRevision",
        "blocks",
      ],
      properties: {
        file: text,
        sourceVersion: { enum: [1, 2] },
        candidateVersion: { enum: [2] },
        sourceRevision: sha256,
        candidateRevision: sha256,
        review: sha256,
        blocks: offset,
        candidate: text,
      },
    },
    run: async (
      input: Parameters<typeof import("./block-edit.js").previewContentUpgrade>[1],
      { root }: Host,
    ) => (await import("./block-edit.js")).previewContentUpgrade(root, input),
  }),
  defineOperation({
    id: "content.upgrade.apply",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "write",
    changes: ["sources"],
    idempotent: true,
    summary: "Recompute and apply the reviewed native JSON v2 upgrade under the source lock.",
    input: {
      type: "object",
      required: ["file", "expectedSourceRevision", "candidateRevision"],
      additionalProperties: false,
      properties: {
        file: text,
        expectedSourceRevision: sha256,
        candidateRevision: sha256,
      },
    },
    output: sourceWriteResult,
    run: async (
      input: Parameters<typeof import("./block-edit.js").applyContentUpgrade>[1],
      { root }: Host,
    ) => (await import("./block-edit.js")).applyContentUpgrade(root, input),
  }),
  defineOperation({
    id: "fragment.preview",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Preview replacement Markdown for a single-source local fragment and compare compiled project pages.",
    input: {
      type: "object",
      required: ["id", "file", "markdown"],
      additionalProperties: false,
      properties: { id: text, context, file: text, markdown: { type: "string" } },
    },
    output: {
      type: "object",
      required: [
        "variant",
        "file",
        "snapshot",
        "sourceRevision",
        "candidateRevision",
        "changedRoutes",
      ],
      properties: { ...reviewedSource, variant: text, changedRoutes: paths },
    },
    run: async (
      input: Parameters<typeof import("./fragment-edit.js").previewFragment>[1],
      { root }: Host,
    ) => (await import("./fragment-edit.js")).previewFragment(root, input),
  }),
  defineOperation({
    id: "fragment.apply",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    effect: "write",
    changes: ["sources"],
    idempotent: true,
    summary: "Commit reviewed shared Markdown against its project snapshot and candidate digest.",
    input: {
      type: "object",
      required: ["id", "file", "markdown", "expectedSnapshot", "candidateRevision"],
      additionalProperties: false,
      properties: {
        id: text,
        context,
        file: text,
        markdown: { type: "string" },
        expectedSnapshot: text,
        candidateRevision: text,
        review: sha256,
      },
    },
    output: sourceWriteResult,
    run: async (
      input: Parameters<typeof import("./fragment-edit.js").applyFragment>[1],
      { root }: Host,
    ) => (await import("./fragment-edit.js")).applyFragment(root, input),
  }),
  defineOperation({
    id: "navigation.preview",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary: "Review the discovered page order for a local folder navigation edit.",
    input: {
      type: "object",
      required: ["file", "pages"],
      additionalProperties: false,
      properties: { file: text, pages: { type: "array", items: text } },
    },
    output: {
      type: "object",
      required: ["file", "before", "after", "snapshot", "sourceRevision", "candidateRevision"],
      properties: { ...reviewedSource, before: paths, after: paths },
    },
    run: async (
      input: Parameters<typeof import("./navigation-edit.js").previewNavigation>[1],
      { root }: Host,
    ) => (await import("./navigation-edit.js")).previewNavigation(root, input),
  }),
  defineOperation({
    id: "navigation.apply",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "write",
    changes: ["sources"],
    idempotent: true,
    summary:
      "Apply reviewed navigation bytes under the source lock, checking the project revision.",
    input: {
      type: "object",
      required: ["file", "pages", "expectedSnapshot", "candidateRevision"],
      additionalProperties: false,
      properties: {
        file: text,
        pages: { type: "array", items: text },
        expectedSnapshot: text,
        candidateRevision: text,
        review: sha256,
      },
    },
    output: sourceWriteResult,
    run: async (
      input: Parameters<typeof import("./navigation-edit.js").applyNavigation>[1],
      { root }: Host,
    ) => (await import("./navigation-edit.js")).applyNavigation(root, input),
  }),
  defineOperation({
    id: "content.mdx.inspect",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "List a page of editable MDX elements and their source positions without rendering the page. Continue with nextOffset and expectedRevision.",
    input: {
      type: "object",
      required: ["file"],
      additionalProperties: false,
      properties: {
        file: text,
        offset,
        limit: { type: "integer", minimum: 1, maximum: 100 },
        expectedRevision: sha256,
      },
    },
    output: {
      type: "object",
      required: ["file", "revision", "ownership", "total", "elements"],
      properties: {
        file: text,
        revision: sha256,
        ownership: { enum: ["local", "upstream"] },
        total: offset,
        elements: mdxElements,
        nextOffset: { type: "integer", minimum: 1 },
      },
    },
    run: async (
      input: Parameters<typeof import("./mdx-preview.js").inspectMdx>[1],
      { root }: Host,
    ) => (await import("./mdx-preview.js")).inspectMdx(root, input),
  }),
  defineOperation({
    id: "content.mdx.preview",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Inspect supported MDX properties or preview a revision-pinned literal edit in Markdown and HTML.",
    input: {
      type: "object",
      required: ["file"],
      additionalProperties: false,
      properties: { file: text, expectedRevision: text, edit: mdxAttributeEdit },
    },
    output: {
      type: "object",
      required: [
        "file",
        "revision",
        "sourceRevision",
        "snapshot",
        "candidateRevision",
        "ownership",
        "elements",
        "preview",
      ],
      properties: {
        ...reviewedSource,
        revision: text,
        ownership: { enum: ["local", "upstream"] },
        candidate: { type: "string" },
        elements: mdxElements,
        preview: {
          type: "object",
          required: ["title", "html", "markdown"],
          properties: {
            title: { type: "string" },
            html: { type: "string" },
            markdown: { type: "string" },
          },
        },
      },
    },
    run: async (
      input: Parameters<typeof import("./mdx-preview.js").previewMdx>[1],
      { root }: Host,
    ) => (await import("./mdx-preview.js")).previewMdx(root, input),
  }),
  defineOperation({
    id: "content.mdx.apply",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "write",
    changes: ["sources"],
    idempotent: true,
    summary:
      "Apply a reviewed literal attribute edit to a locally owned MDX page under the source lock.",
    input: {
      type: "object",
      required: ["file", "edit", "expectedRevision", "candidateRevision"],
      additionalProperties: false,
      properties: {
        file: text,
        edit: mdxAttributeEdit,
        expectedRevision: sha256,
        candidateRevision: sha256,
        expectedSnapshot: sha256,
        review: sha256,
      },
    },
    output: sourceWriteResult,
    run: async (input: Parameters<typeof import("./mdx-preview.js").applyMdx>[1], { root }: Host) =>
      (await import("./mdx-preview.js")).applyMdx(root, input),
  }),
]
