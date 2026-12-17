import { readFile } from "node:fs/promises"
import { join } from "node:path"

const directory = process.argv[2]
if (!directory)
  throw Error("Pass the directory containing the five <framework>-receipt.json files.")
console.log("# Tagged project migration receipts\n")
console.log(
  "Each source row lists its native output, the first located error of each kind with its occurrence count, or the skipped dependency that blocks it. Rebuild the JSON receipts for all diagnostic occurrences. These checks cover the selected content directories.\n",
)
/**
 * @typedef {{
 *   tag: string, revision: string, source: string, planRevision: string,
 *   summary: { ready: number, pages: number },
 *   build: { error?: string, documents: number, redirects: number, inventoryRevision: string },
 *   skipped: { file: string, reason?: string, findings: { code: string, line?: number, message: string }[] }[],
 *   pages: { file: string, route: string, oldUrl: string }[],
 * }} MigrationReceipt
 */

/** @param {unknown} value */
const escape = (value) =>
  String(value)
    .replaceAll("|", "\\|")
    .replace(/[\r\n]+/g, " ")
for (const name of ["mintlify", "docusaurus", "starlight", "vitepress", "nextra"]) {
  const receipt = /** @type {MigrationReceipt} */ (
    JSON.parse(await readFile(join(directory, name + "-receipt.json"), "utf8"))
  )
  const { tag, revision, source, summary, build, planRevision } = receipt
  if (build.error || build.documents !== summary.ready)
    throw Error(name + " has no successful build.")
  const skipped = new Map(receipt.skipped.map((entry) => [entry.file, entry]))
  const direct = receipt.skipped.filter((entry) => entry.findings.length).length
  console.log("## " + name + "\n")
  console.log(
    `Tag \`${tag}\` at \`${revision}\`, directory \`${source}\`. ${build.documents}/${summary.pages} native pages and ${build.redirects} old URLs checked. ${direct} pages have direct errors and ${skipped.size - direct} depend on a skipped page.\n`,
  )
  console.log(`Plan \`${planRevision}\`. Built inventory \`${build.inventoryRevision}\`.\n`)
  console.log("| Source file | Result |\n| --- | --- |")
  for (const page of receipt.pages) {
    const blocked = skipped.get(page.file)
    /** @type {Map<string, { count: number, line: number | undefined, message: string }>} */
    const reasons = new Map()
    for (const { code, line, message } of blocked?.findings ?? []) {
      const reason = reasons.get(code)
      if (reason) reason.count++
      else reasons.set(code, { count: 1, line, message })
    }
    const result = [...reasons]
      .map(([code, item]) => `${code} ×${item.count} (L${item.line ?? "?"}) ${item.message}`)
      .join(" · ")
    console.log(
      "| " +
        escape(page.file) +
        " | " +
        escape(result || blocked?.reason || page.oldUrl + " → " + page.route) +
        " |",
    )
  }
  console.log()
}
