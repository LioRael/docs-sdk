import { execFileSync } from "node:child_process"
import { readFile } from "node:fs/promises"
import { isDeepStrictEqual } from "node:util"
import { parseContentMarkdown, projectContent } from "@docs-sdk-dev/core/content"
import { compileMarkdown } from "../packages/core/src/markdown.ts"

const inputs = process.argv.slice(2)
const paths = inputs.length
  ? inputs
  : execFileSync("git", ["ls-files", "-z", "--", "*.md"], { encoding: "utf8" })
      .split("\0")
      .filter(Boolean)
const files = [...new Set(paths)].sort()
if (!files.length) throw new Error("The Markdown corpus is empty.")
const sourceChanges: string[] = []
const treeChanges: string[] = []
const breakWhitespace: string[] = []
const otherHtmlChanges: string[] = []
let exactMarkdown = 0
let blocks = 0
let opaqueBlocks = 0
let bytes = 0
for (const file of files) {
  const buffer = await readFile(file)
  const source = buffer.toString("utf8")
  const parsed = parseContentMarkdown(source)
  bytes += buffer.byteLength
  blocks += parsed.content.blocks.length
  opaqueBlocks += parsed.content.blocks.filter((block) => block.type === "markdown").length
  if (!Buffer.from(parsed.source).equals(buffer)) sourceChanges.push(file)
  const result = projectContent(parsed.content)
  if (result.markdown === source) exactMarkdown++
  if (!isDeepStrictEqual(parseContentMarkdown(result.markdown).content, parsed.content))
    treeChanges.push(file)
  const direct = compileMarkdown(source, "source.md").html
  if (direct !== result.html) {
    if (direct.replaceAll("<br>\n", "<br>") === result.html.replaceAll("<br>\n", "<br>"))
      breakWhitespace.push(file)
    else otherHtmlChanges.push(file)
  }
}

console.log(
  JSON.stringify(
    {
      files: files.length,
      bytes,
      blocks,
      opaqueBlocks,
      exactMarkdown,
      sourceChanges,
      treeChanges,
      breakWhitespace,
      otherHtmlChanges,
    },
    null,
    2,
  ),
)
if (sourceChanges.length || treeChanges.length || otherHtmlChanges.length) process.exitCode = 1
