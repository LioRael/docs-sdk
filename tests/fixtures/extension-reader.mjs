import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { openDocs } from "@docs-sdk-dev/reader"
import { composeContent } from "@docs-sdk-dev/reader/composition"

const [directory, revision] = process.argv.slice(2)
const reader = await openDocs({ revision, host: {
  readBytes: path => readFile(join(directory, path)),
  sha256: bytes => createHash("sha256").update(bytes).digest("hex"),
} })
const page = reader.reader.lookup({ scope: "guide", id: "native" })
const original = await reader.resolve("fragment:guide/native")
if (original.status !== "exact") throw new Error("Missing published source fragment.")
const fallback = composeContent(original.value.data, { kind: "placement", placement: "react" }, {}).content
const text = node => "value" in node ? node.value : node.children?.map(text).join("") ?? ""
const paragraphs = fallback.blocks.filter(block => block.type === "paragraph")
process.stdout.write(renderToStaticMarkup(createElement("article", null, createElement("h1", null, page.title),
  ...paragraphs.map((block, i) => createElement("p", { key: i }, text(block))))))
