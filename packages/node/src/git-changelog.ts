import { inlineSource } from "@docs-sdk-dev/core/sources"
import { createHash } from "node:crypto"
import { defineCollection, postTemplate } from "@docs-sdk-dev/core/authoring"
import { readGitHistory } from "./git-source.js"
import type { DeliveryAdapter } from "./publication-targets.js"

const xml = (value: string) =>
  value
    .replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")

/** A generated collection and an optional RSS delivery backed by the same pinned commits. */
export async function gitChangelog(
  repository: string,
  options: { commit: string; baseUrl: string; limit?: number; scope?: string; title?: string },
) {
  const base = new URL(options.baseUrl)
  if (
    !["https:", "http:"].includes(base.protocol) ||
    base.username ||
    base.password ||
    base.search ||
    base.hash
  )
    throw new Error("Expected the public HTTP(S) base URL of the documentation.")
  if (!base.pathname.endsWith("/")) base.pathname += "/"
  const scope = options.scope ?? "changelog",
    title = options.title ?? "Changelog"
  const records = await readGitHistory(repository, options.commit, options.limit)
  const collection = defineCollection({
    id: scope,
    scope,
    template: postTemplate(),
    from: inlineSource(() =>
      records.map((record) => ({
        id: record.commit,
        title: record.title,
        source: "git/commits/" + record.commit,
        data: {
          body:
            "Commit `" +
            record.commit +
            "` on " +
            record.date +
            ".\n" +
            (record.body
              ? "\n" +
                record.body
                  .split("\n")
                  .map((line) => "    " + line)
                  .join("\n") +
                "\n"
              : ""),
        },
      })),
    ),
  })
  const version = createHash("sha256")
    .update(JSON.stringify([1, records, scope, title, base.href]))
    .digest("hex")
  const feed: DeliveryAdapter = {
    id: "changelog-rss",
    version,
    requires: ["markdown"],
    async deliver(manifest) {
      const documents = new Map(
        manifest.documents
          .filter(
            (item) =>
              item.identity.scope === scope && !Object.keys(item.identity.dimensions).length,
          )
          .map((item) => [item.identity.id, item]),
      )
      const items = records.map((record) => {
        const doc = documents.get(record.commit)
        if (!doc) throw new Error("Missing changelog document for " + record.commit)
        const href = new URL(doc.markdown, base).href
        return (
          "<item><title>" +
          xml(doc.title) +
          "</title><link>" +
          xml(href) +
          '</link><guid isPermaLink="false">' +
          record.commit +
          "</guid><pubDate>" +
          new Date(record.date).toUTCString() +
          "</pubDate><description>" +
          xml(record.body || doc.title) +
          "</description></item>"
        )
      })
      return {
        "feed.xml":
          '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>' +
          xml(title) +
          "</title><link>" +
          xml(base.href) +
          "</link><description>" +
          xml(title) +
          "</description>" +
          items.join("") +
          "</channel></rss>\n",
      }
    },
  }
  return { collection, feed }
}
