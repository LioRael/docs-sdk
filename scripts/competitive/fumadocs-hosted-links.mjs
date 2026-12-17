// The upstream GitHub deployment was built from the exact revision used by this trial.
import { createHash } from "node:crypto"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { join, posix } from "node:path"
import { parse } from "parse5"
import { markdownLinks } from "@docs-sdk-dev/core"

const deployment = "https://fumadocs-3wpi97e9n-fumadocs.vercel.app"
const publicOrigin = "https://www.fumadocs.dev"

/**
 * @typedef {{ attrs?: { name: string, value: string }[], tagName?: string, childNodes?: ParsedNode[] }} ParsedNode
 * @typedef {{ status: number, canonical?: string, ids?: string[], sha256?: string }} HostRecord
 * @typedef {{ target: string, deploymentUrl: string, sha256: string | undefined }} LinkProof
 * @typedef {{
 *   severity: string, source: string, code: string, message: string,
 *   fix: { to: string, range: { start: number, end: number } }
 * }} PlanDiagnostic
 * @typedef {{
 *   pages: { file: string, bodyLine: number, oldUrl: string }[],
 *   diagnostics: PlanDiagnostic[],
 *   skipped: { file: string }[],
 * }} MigrationPlan
 */

/** @param {string} html */
function inspectHtml(html) {
  /** @type {string | undefined} */
  let canonical
  /** @type {string | undefined} */
  let title
  /** @type {Set<string>} */
  const ids = new Set()
  /** @param {ParsedNode} node */
  function visit(node) {
    const attrs = Object.fromEntries(
      (node.attrs ?? []).map((attr) => /** @type {const} */ ([attr.name, attr.value])),
    )
    if (attrs.id) ids.add(attrs.id)
    if (node.tagName === "meta" && attrs.property === "og:url") canonical = attrs.content
    if (node.tagName === "meta" && attrs.property === "og:title") title = attrs.content
    for (const child of node.childNodes ?? []) visit(child)
  }
  visit(parse(html))
  return {
    ids: [...ids],
    canonical,
    title,
    sha256: createHash("sha256").update(html).digest("hex"),
  }
}

/** @param {Map<string, Promise<HostRecord>>} [cache] */
export function hostedLinkResolver(cache = new Map()) {
  /**
   * @param {string} path
   * @returns {Promise<HostRecord>}
   */
  async function verify(path) {
    const cacheDir = process.env.FUMADOCS_HOST_CACHE
    const cacheFile =
      cacheDir &&
      join(
        cacheDir,
        createHash("sha256")
          .update(deployment + path)
          .digest("hex") + ".json",
      )
    if (cacheFile) {
      try {
        return /** @type {HostRecord} */ (JSON.parse(await readFile(cacheFile, "utf8")))
      } catch (error) {
        if (error.code !== "ENOENT") throw error
      }
    }
    let response
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        response = await fetch(deployment + path, { signal: AbortSignal.timeout(45000) })
        if (response.status < 500 && response.status !== 429) break
        throw new Error("Upstream returned " + response.status + " for " + path)
      } catch (error) {
        if (attempt === 3) throw error
        await new Promise((done) => setTimeout(done, attempt * 1000))
      }
    }
    if (!response.ok || new URL(response.url).origin !== deployment)
      return { status: response.status }
    const proof = inspectHtml(await response.text())
    const { ids, sha256, title } = proof
    let canonical = proof.canonical
    if (
      !canonical ||
      new URL(canonical).origin !== publicOrigin ||
      new URL(canonical).pathname !== new URL(response.url).pathname
    ) {
      // Upstream blog pages put the site homepage in og:url. Check the actual public page and title before linking.
      canonical = new URL(new URL(response.url).pathname, publicOrigin).href
      const published = await fetch(canonical, { signal: AbortSignal.timeout(45000) })
      if (!published.ok || new URL(published.url).origin !== publicOrigin || !title)
        return { status: response.status }
      const publishedProof = inspectHtml(await published.text())
      if (publishedProof.title !== title) return { status: response.status }
      canonical = published.url
    }
    const record = { status: response.status, canonical, ids, sha256 }
    if (cacheFile) {
      await mkdir(cacheDir, { recursive: true })
      await writeFile(cacheFile, JSON.stringify(record))
    }
    return record
  }
  /** @param {string} url */
  return async function resolveLink(url) {
    const { pathname, search, hash } = new URL(url, deployment)
    if (!cache.has(pathname)) cache.set(pathname, verify(pathname))
    const proof = await cache.get(pathname)
    if (!proof.canonical || (hash && !proof.ids.includes(decodeURIComponent(hash.slice(1))))) return
    return {
      target: proof.canonical + search + hash,
      deploymentUrl: deployment + pathname,
      sha256: proof.sha256,
    }
  }
}

/** Only replace a destination when its original HTML and requested anchor exist in the pinned deployment. */
/**
 * @param {string} host
 * @param {MigrationPlan} plan
 * @param {(url: string) => Promise<LinkProof | undefined>} resolveLink
 * @param {string} phase
 */
export async function retainHostedLinks(host, plan, resolveLink, phase) {
  const pages = new Map(plan.pages.map((page) => [page.file, page]))
  const direct = new Set(
    plan.diagnostics.filter((item) => item.severity === "error").map((item) => item.source),
  )
  const blocked = phase === "transitive" ? new Set(plan.skipped.map((item) => item.file)) : direct
  // The root lib targets ES2023, which does not yet declare Map.groupBy.
  const groups = /** @type {Map<string, PlanDiagnostic[]>} */ (
    Map.groupBy(
      plan.diagnostics.filter((item) =>
        phase === "unknown"
          ? item.code === "MIGRATE_LINK_UNKNOWN"
          : item.code === "MIGRATE_LINK" &&
            !direct.has(item.source) &&
            (phase !== "transitive" || blocked.has(item.source)),
      ),
      (/** @type {PlanDiagnostic} */ item) => item.source,
    )
  )
  const queue = [...groups]
  /** @type {({ file: string, url: string } & LinkProof)[]} */
  const receipts = []
  async function worker() {
    while (queue.length) {
      const [file, diagnostics] = /** @type {[string, PlanDiagnostic[]]} */ (queue.pop())
      const page = pages.get(file)
      const path = join(host, file)
      let source = await readFile(path, "utf8")
      const body = source
        .split("\n")
        .slice(page.bodyLine - 1)
        .join("\n")
      const offset = source.length - body.length
      /** @type {{ start: number, end: number, url: string, suffix?: string }[]} */
      const edits = []
      if (phase === "unknown") {
        const unknown = new Set(
          diagnostics.map((item) =>
            item.message.slice("Link ".length, -" matches no migrated page.".length),
          ),
        )
        for (const { url, range, image, media } of markdownLinks(body, {
          mdx: file.endsWith(".mdx"),
          sourceRanges: true,
        })) {
          if (
            !range ||
            !unknown.has(url) ||
            image ||
            media ||
            !url.startsWith("/") ||
            url.startsWith("//")
          )
            continue
          edits.push({ start: offset + range.start, end: offset + range.end, url })
        }
      } else {
        for (const { fix } of diagnostics) {
          const [path, suffix] = /^([^?#]*)(.*)$/.exec(fix.to).slice(1)
          const target = pages.get(posix.join(posix.dirname(file), path))
          if (!target || !blocked.has(target.file)) continue
          // The plan's range covers the path. Keep the original query and fragment in the source.
          edits.push({ ...fix.range, url: target.oldUrl + suffix, suffix })
        }
      }
      const locations = new Set()
      for (const edit of edits.sort((a, b) => b.start - a.start)) {
        if (locations.has(edit.start)) continue
        locations.add(edit.start)
        const proof = await resolveLink(edit.url)
        if (!proof) continue
        const replacement = edit.suffix !== undefined ? proof.target.split(/[?#]/)[0] : proof.target
        source = source.slice(0, edit.start) + replacement + source.slice(edit.end)
        receipts.push({ file, url: edit.url, ...proof })
      }
      await writeFile(path, source)
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker))
  return receipts.sort((a, b) => a.file.localeCompare(b.file) || a.url.localeCompare(b.url))
}
