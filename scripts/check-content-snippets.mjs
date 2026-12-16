import { execFileSync, spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"

const extensions = new Map([
  ["js", "js"],
  ["javascript", "js"],
  ["jsx", "jsx"],
  ["ts", "ts"],
  ["typescript", "ts"],
  ["tsx", "tsx"],
  ["vue", "vue"],
  ["svelte", "svelte"],
  ["html", "html"],
  ["css", "css"],
  ["json", "json"],
  ["jsonc", "jsonc"],
  ["yaml", "yaml"],
  ["yml", "yaml"],
  ["md", "md"],
  ["markdown", "md"],
  ["mdx", "mdx"],
])

const files = process.argv.slice(2)
if (!files.length) {
  const paths = execFileSync(
    "git",
    [
      "ls-files",
      "-z",
      "--cached",
      "--others",
      "--exclude-standard",
      "--",
      "apps",
      "examples",
      "packages/create",
      "starter",
    ],
    { encoding: "utf8" },
  )
  files.push(...new Set(paths.split("\0").filter((file) => file.endsWith(".json"))))
}

/** @type {Map<string, { error: string, value: string }>} */
const formatted = new Map()
let checked = 0
/**
 * @param {string} path
 * @param {string} key
 */
const pointer = (path, key) => path + "/" + key.replaceAll("~", "~0").replaceAll("/", "~1")
/**
 * Parsed JSON reaches this walk unvalidated; each branch checks the fields it reads.
 * @param {Record<string, unknown> | null | undefined} node
 * @param {string} file
 * @param {string} [path]
 */
function visit(node, file, path = "") {
  if (!node || typeof node !== "object") return
  if (
    node.type === "codeBlock" &&
    typeof node.value === "string" &&
    typeof node.language === "string"
  ) {
    const extension = extensions.get(node.language.toLowerCase())
    const positionSensitive =
      /(?:^|\s)(?:twoslash|preserve-format)(?:\s|$)/.test(node.meta ?? "") ||
      /(?:^|\n)[\t ]*\/\/[\t ]*\^\?/u.test(node.value)
    if (extension && !positionSensitive) {
      const key = extension + "\0" + node.value
      let result = formatted.get(key)
      if (!result) {
        const { error, status, stderr, stdout } = spawnSync(
          "bun",
          ["fmt", "--no-script", "--stdin-filepath=snippet." + extension],
          { input: node.value, encoding: "utf8" },
        )
        if (error) throw error
        result = {
          error: status === 0 ? "" : stderr.trim() || "Formatter failed.",
          value: stdout.trimEnd(),
        }
        formatted.set(key, result)
      }
      checked++
      if (result.error || result.value !== node.value.trimEnd()) {
        console.error(
          file +
            "#" +
            path +
            "/value: " +
            (result.error || "Format the " + node.language + " snippet."),
        )
        process.exitCode = 1
      }
    }
  }
  for (const [key, child] of Object.entries(node)) visit(child, file, pointer(path, key))
}
for (const file of files) visit(JSON.parse(readFileSync(file, "utf8")), file)
if (!process.exitCode)
  console.log(
    "Checked " + checked + " structured code snippets across " + files.length + " JSON files.",
  )
