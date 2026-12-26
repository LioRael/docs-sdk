import { posix } from "node:path"
import { markdownLinks } from "@docs-sdk-dev/core"
import { projectRedirects, type Snapshot } from "@docs-sdk-dev/node/internal/project"
import { diagnoseSnapshot } from "./diagnostics.js"
import { redirectRepairs } from "./workflow.js"
import type { CodeChange } from "./autopilot-git.js"
import { escaped, mentionPattern, referenceIndex } from "./autopilot-references.js"
import { pagesFor, type AutopilotConfig } from "./autopilot-config.js"

import type {
  AutopilotFinding as Finding,
  AutopilotCandidate as Candidate,
} from "@docs-sdk-dev/node/internal/authoring"
export type { Finding, Candidate }

export function draftFiles(pages: Map<string, string>) {
  const files = new Map<string, Candidate>()
  function propose(file: string, after: string, reason: string) {
    const before = pages.get(file) ?? null
    if (after === before) files.delete(file)
    else
      files.set(file, {
        file,
        before,
        after,
        reasons: [...new Set([...(files.get(file)?.reasons ?? []), reason])],
      })
  }
  return { files, propose, read: (file: string) => files.get(file)?.after ?? pages.get(file) }
}

export async function analyzePages(
  root: string,
  snapshot: Snapshot,
  config: AutopilotConfig,
  plan: boolean,
) {
  const pages = pagesFor(snapshot, config)
  const draft = draftFiles(pages)
  const findings: Finding[] = []
  let agentAllowed = config.mode === "markdown"
  let documents = pages.size
  if (config.mode === "sdk") {
    const report = await diagnoseSnapshot(
      root,
      snapshot,
      async ({ restricted, documents: compiled, analysis: { definition, model } }) => {
        documents = compiled.length
        if (restricted) {
          pages.clear()
          findings.push({
            kind: "diagnostic",
            severity: "warning",
            message:
              "This project has an access policy. Review locally. Automatic edits and agent requests are disabled.",
          })
          return
        }
        agentAllowed = true
        if (!plan) return
        const redirects = projectRedirects(
          compiled,
          definition.redirects,
          definition.editions,
          definition.dimensions,
          definition.urls,
        )
        if (!redirects.length) return
        const { repairs } = await redirectRepairs({
          snapshot,
          documents: compiled,
          model,
          redirects,
          privateSources: new Set(),
        })
        for (const repair of repairs) {
          if (!pages.has(repair.file)) continue
          for (const edit of repair.edits) {
            const message =
              "Follow the verified redirect from " + edit.from + " to " + edit.to + "."
            findings.push({
              kind: "link",
              severity: "info",
              file: repair.file,
              line: edit.line,
              message,
            })
            draft.propose(repair.file, repair.after, message)
          }
        }
      },
    )
    for (const { code, severity, message, location, domain, waived } of report.diagnostics) {
      if (waived) continue
      findings.push({
        kind:
          code.includes("derivation") || code.includes("OVERLAY")
            ? "translation"
            : domain === "contract"
              ? "contract"
              : "diagnostic",
        code,
        severity,
        message,
        file: location?.source,
        line: location?.line,
        target: location?.entity ?? location?.document,
      })
    }
  } else {
    for (const [file, source] of pages) {
      try {
        for (const { url, line } of markdownLinks(source, { mdx: file.endsWith(".mdx") })) {
          const path = url.split(/[?#]/, 1)[0]!
          if (!/\.mdx?$/i.test(path) || /^(?:\/|[a-z]+:)/i.test(path)) continue
          const target = posix.join(posix.dirname(file), decodeURIComponent(path))
          if (!snapshot.files.has(target))
            findings.push({
              kind: "link",
              severity: "error",
              file,
              line,
              message: "Missing relative Markdown target " + url + ".",
            })
        }
      } catch {
        findings.push({
          kind: "diagnostic",
          severity: "error",
          file,
          message: "Cannot parse this page or a link in it.",
        })
      }
    }
  }
  return { pages, draft, findings, documents, agentAllowed }
}

export function matchChanges(
  changes: CodeChange[],
  analysis: Awaited<ReturnType<typeof analyzePages>>,
) {
  const { pages, draft, findings } = analysis
  const indexes = new Map<string, ReturnType<typeof referenceIndex>>()
  for (const [index, change] of changes.entries()) {
    const { kind, name, before, after } = change
    const pattern = mentionPattern(change)
    let matched = false
    for (const [file, text] of pages) {
      const at = text.search(pattern)
      if (at < 0) continue
      if (kind !== "version" && !indexes.has(file)) indexes.set(file, referenceIndex(file, text))
      const locations = indexes.get(file)?.(pattern).locations
      if (kind !== "version" && locations && !locations.length) continue
      matched = true
      if (before === undefined) break
      const evidence = { file, change: index }
      if (kind === "version" && after) {
        // Restrict mechanical upgrades to exact installer arguments; never rewrite release history or ranges.
        const command = new RegExp(
          "(^[ \\t$>]*(?:(?:npm|pnpm) (?:i|install|add)|(?:yarn|bun) add)(?:[ \\t]+--?[\\w-]+)*[ \\t]+" +
            escaped(name) +
            "@)" +
            escaped(before) +
            "(?=\\s|$)",
          "gm",
        )

        const source = draft.read(file)!
        const offset = source.search(command)
        if (offset < 0) continue
        const message =
          "Update the exact " +
          name +
          " install example from " +
          before +
          " to " +
          after +
          ". Verify that the package has shipped."
        draft.propose(
          file,
          source.replace(command, (_match, prefix: string) => prefix + after),
          message,
        )
        findings.push({
          ...evidence,
          kind: "reference",
          severity: "info",
          message,
          line: source.slice(0, offset).split("\n").length,
        })
      } else if (kind !== "version") {
        findings.push({
          ...evidence,
          line: locations?.[0]?.line ?? text.slice(0, at).split("\n").length,
          ...(locations && { locations }),
          kind: "reference",
          severity: "warning",
          message:
            "Review " +
            name +
            " here. Its " +
            kind +
            " " +
            (after === undefined ? "was removed." : "changed."),
        })
      }
    }
    if (!matched && before === undefined && (kind === "declaration" || kind === "endpoint"))
      findings.push({
        kind: "coverage",
        change: index,
        severity: "info",
        target: name,
        message:
          "No mention of " + name + " in the selected pages. Check whether it needs a guide.",
      })
  }
}
