import { createHash } from "node:crypto"
import { DocsError, documentKey, type Identity } from "@docs-sdk-dev/reader"
import type { DeliveryAdapter } from "./publication-targets.js"

export interface PublishedSkill {
  name: string
  description: string
  /** Host-authored instructions. Selected documentation is copied alongside them as references. */
  instructions: string
  references: readonly { name: string; document: Identity; section?: string }[]
}
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const sha = (content: string) => createHash("sha256").update(content).digest("hex")

export function skillPublication(skills: readonly PublishedSkill[]): DeliveryAdapter {
  return {
    id: "skills",
    version: "1",
    requires: ["markdown"],
    async deliver(manifest, host) {
      if (!host.package?.name || !host.package.version)
        throw new DocsError(
          "DOCS_SKILL_PACKAGE",
          "A published skill must identify its owning package and version.",
          { source: "package.json" },
        )
      const files: Record<string, string> = {}
      for (const skill of skills) {
        if (
          !slug.test(skill.name) ||
          !skill.description.trim() ||
          !skill.instructions.trim() ||
          skill.name + "/SKILL.md" in files
        )
          throw new DocsError(
            "DOCS_SKILL_INVALID",
            "Expected a distinct skill name, description and instructions.",
            { source: skill.name },
          )
        const references = []
        for (const ref of skill.references) {
          const file = "references/" + ref.name + ".md"
          if (!slug.test(ref.name) || Object.hasOwn(files, skill.name + "/" + file))
            throw new DocsError("DOCS_SKILL_INVALID", "Expected a unique reference name.", {
              source: ref.name,
            })
          const doc = manifest.documents.find((item) => item.key === documentKey(ref.document))
          const body = host.markdown(ref.document, ref.section)
          if (!doc || body === undefined)
            throw new DocsError(
              "DOCS_SKILL_REFERENCE",
              "The selected edition or section is absent.",
              { source: ref.name },
            )
          files[skill.name + "/" + file] = body
          references.push({
            file,
            identity: doc.identity,
            route: doc.route,
            ...(ref.section && { section: ref.section }),
            sha256: sha(body),
          })
        }
        const instructions = [
          "---",
          "name: " + skill.name,
          "description: " + JSON.stringify(skill.description),
          "---",
          "",
          skill.instructions.trim(),
          "",
          ...references.map((ref) => "- [" + ref.file + "](" + ref.file + ")"),
          "",
        ].join("\n")
        files[skill.name + "/SKILL.md"] = instructions
        files[skill.name + "/receipt.json"] =
          JSON.stringify(
            {
              schemaVersion: 1,
              package: host.package,
              buildRevision: manifest.buildRevision,
              instructionsSha256: sha(instructions),
              references,
            },
            null,
            2,
          ) + "\n"
      }
      return files
    },
  }
}
