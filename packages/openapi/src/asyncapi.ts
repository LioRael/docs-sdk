import { defineSource } from "@docs-sdk-dev/core/sources"
import { LineCounter, parseDocument, stringify } from "yaml"
import { DocsError, type EntityInput } from "@docs-sdk-dev/core"
import type { SourceContext } from "@docs-sdk-dev/core/sources"
import { pageId, referenceRecord } from "./schema-reference.js"
export { schemaReferenceTemplate } from "./schema-reference.js"

type ObjectValue = Record<string, unknown>
const object = (value: unknown): value is ObjectValue =>
  !!value && typeof value === "object" && !Array.isArray(value)

/** Extract AsyncAPI 3 document sections, channels and operations. References resolve against the captured file only. */
export function asyncapi(file: string) {
  return defineSource({
    sourceId: "asyncapi",
    load: async ({ read, scope }: SourceContext) => {
      const input = await read(file)
      const lines = new LineCounter()
      const parsed = parseDocument(input.text, { lineCounter: lines, uniqueKeys: true })
      const fail = (message: string, field?: string): never => {
        throw new DocsError("DOCS_ASYNCAPI_SCHEMA", message, { source: file, field })
      }
      if (parsed.errors.length) return { records: fail(parsed.errors[0]!.message) }
      const root: unknown = parsed.toJS()
      if (
        !object(root) ||
        typeof root.asyncapi !== "string" ||
        !/^3\.\d+\.\d+$/.test(root.asyncapi) ||
        !object(root.info) ||
        typeof root.info.version !== "string" ||
        typeof root.info.title !== "string"
      )
        return {
          records: fail("Expected an AsyncAPI 3 document with info.title and info.version."),
        }
      function decodePointer(ref: string, path: string) {
        try {
          return decodeURIComponent(ref)
        } catch {
          return fail("Malformed JSON Pointer.", path)
        }
      }
      function resolveRef(value: unknown, path: string): ObjectValue {
        const seen = new Set<string>()
        while (object(value) && "$ref" in value) {
          const ref = value.$ref
          if (typeof ref !== "string" || !ref.startsWith("#/"))
            return fail("Expected a same-document JSON Pointer reference.", path)
          if (seen.has(ref)) return fail("Reference cycle at " + ref, path)
          seen.add(ref)
          value = root
          for (const raw of decodePointer(ref, path).slice(2).split("/")) {
            const key = raw.replace(/~1/g, "/").replace(/~0/g, "~")
            if (!object(value) || !Object.hasOwn(value, key))
              return fail("Missing reference " + ref, path)
            value = value[key]
          }
        }
        if (!object(value)) return fail("Expected an object at " + path, path)
        return value
      }
      function record(
        name: string,
        kind: string,
        value: ObjectValue,
        location: string[],
        relations: EntityInput["relations"] = [],
      ) {
        const node = parsed.getIn(location, true) as { range?: readonly number[] } | undefined
        const origin = {
          source: file,
          revision: input.revision,
          symbol: location.join("."),
          ...(node?.range && {
            range: {
              start: lines.linePos(node.range[0]!).line,
              end: lines.linePos(Math.max(node.range[0]!, node.range[1]! - 1)).line,
            },
          }),
        }
        const id = kind === "specification" ? kind : kind + "-" + pageId(name),
          subject = (kind === "operation" ? "api:" : "schema:") + scope + "/" + id
        const data = {
          name,
          kind,
          subject,
          language: "yaml" as const,
          definition: stringify(value).trimEnd(),
          description:
            typeof value.description === "string"
              ? value.description
              : typeof value.summary === "string"
                ? value.summary
                : undefined,
        }
        return referenceRecord(
          data,
          [
            {
              id: subject,
              type: kind === "operation" ? "api" : "schema",
              data: { ...value, name, kind },
              provenance: [origin],
              relations,
            },
          ],
          origin,
          id,
        )
      }
      const result = [
        record(
          root.info.title,
          "specification",
          Object.fromEntries(
            Object.entries(root).filter(([key]) => !["channels", "operations"].includes(key)),
          ),
          [],
        ),
      ]
      const channels = new Map<string, string>()
      for (const [id, value] of Object.entries(resolveRef(root.channels ?? {}, "channels"))) {
        const channel = resolveRef(value, "channels." + id)
        const item = record(id, "channel", channel, ["channels", id])
        channels.set(
          "#/channels/" + id.replace(/~/g, "~0").replace(/\//g, "~1"),
          item.data!.subject,
        )
        result.push(item)
      }
      for (const [id, value] of Object.entries(resolveRef(root.operations ?? {}, "operations"))) {
        const op = resolveRef(value, "operations." + id)
        if (op.action !== "send" && op.action !== "receive")
          return { records: fail("Expected send or receive.", "operations." + id + ".action") }
        const channel =
          object(op.channel) &&
          typeof op.channel.$ref === "string" &&
          channels.get(decodePointer(op.channel.$ref, "operations." + id + ".channel"))
        if (!channel)
          return {
            records: fail(
              "Operation must reference a declared channel.",
              "operations." + id + ".channel",
            ),
          }
        if (op.messages !== undefined) {
          if (!Array.isArray(op.messages))
            return {
              records: fail(
                "Expected a list of message references.",
                "operations." + id + ".messages",
              ),
            }
          for (const message of op.messages) resolveRef(message, "operations." + id + ".messages")
        }
        result.push(
          record(
            id,
            "operation",
            op,
            ["operations", id],
            [{ type: "references", target: channel }],
          ),
        )
      }
      return { records: result }
    },
  })
}
