import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { dirname, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { DocsError, type createCompiler } from "@docs-sdk-dev/core"

type ParseMarkdown = NonNullable<
  NonNullable<Parameters<typeof createCompiler>[3]>["parsePlainMarkdown"]
>
type ParseNative = (
  text: string,
  options: { position: true; features: { gfm: true; frontmatter: false } },
) => Exclude<ReturnType<ParseMarkdown>, undefined>

/** Only the build host can load an explicitly installed native parser. */
export async function openBuildMarkdownParser(root: string): Promise<ParseMarkdown | undefined> {
  const backend = process.env.DOCS_SDK_MARKDOWN_PARSER
  if (backend === undefined || backend === "remark") return
  if (backend !== "satteri")
    throw new DocsError(
      "DOCS_MARKDOWN_PARSER",
      "Expected DOCS_SDK_MARKDOWN_PARSER=remark or satteri.",
    )

  const fromProject = createRequire(resolve(root, "package.json"))
  let parse: ParseNative
  try {
    const entry = fromProject.resolve("satteri")
    const metadata = JSON.parse(
      await readFile(resolve(dirname(entry), "../package.json"), "utf8"),
    ) as { name?: string; version?: string }
    if (metadata.name !== "satteri" || metadata.version !== "0.11.7")
      throw new Error("The parser version is not covered by the compatibility gate.")
    const module = (await import(pathToFileURL(entry).href)) as { markdownToMdast?: ParseNative }
    if (typeof module.markdownToMdast !== "function")
      throw new Error("The package does not export markdownToMdast.")
    parse = module.markdownToMdast
  } catch {
    throw new DocsError(
      "DOCS_MARKDOWN_PARSER",
      "The Sätteri build backend requires satteri@0.11.7 as a project dev dependency.",
      { source: "package.json" },
    )
  }

  return (text) => {
    // The 0.11.7 parity corpus found a difference in the source range of the
    // text around escaped angle-bracket autolinks. Leave that input to remark.
    if (/<[^<>\r\n]*\\[^<>\r\n]*>/.test(text)) return
    return parse(text, { position: true, features: { gfm: true, frontmatter: false } })
  }
}
