import assert from "node:assert/strict"
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { openBuildMarkdownParser } from "../packages/node/src/build-markdown-parser.ts"
import { compileMarkdown } from "../packages/core/src/markdown.ts"

test("a native Markdown build parser is explicitly opted in, versioned and falls back for known range differences", async () => {
  const root = await mkdtemp(join(tmpdir(), "docs-markdown-parser-"))
  const env = process.env.DOCS_SDK_MARKDOWN_PARSER
  try {
    delete process.env.DOCS_SDK_MARKDOWN_PARSER
    assert.equal(await openBuildMarkdownParser(root), undefined)
    process.env.DOCS_SDK_MARKDOWN_PARSER = "unknown"
    await assert.rejects(openBuildMarkdownParser(root), /Expected DOCS_SDK_MARKDOWN_PARSER/)
    process.env.DOCS_SDK_MARKDOWN_PARSER = "satteri"
    await assert.rejects(openBuildMarkdownParser(root), /requires satteri@0\.11\.7/)
    const module = join(root, "node_modules/satteri")
    await mkdir(join(module, "dist"), { recursive: true })
    await writeFile(
      join(module, "package.json"),
      JSON.stringify({
        name: "satteri",
        version: "0.11.7",
        type: "module",
        main: "./dist/index.js",
      }),
    )
    await writeFile(
      join(module, "dist/index.js"),
      'export function markdownToMdast(text, options) { if (!options.position || options.features.frontmatter || !options.features.gfm) throw Error("capture options"); return { type: "root", children: [{ type:"paragraph",children:[{type:"text",value:text}]}] }; }',
    )
    const parse = await openBuildMarkdownParser(root)
    assert(parse)
    assert.equal(parse("<foo\\+@bar.example.com>\n"), undefined)
    assert.equal(parse("中文 😀")?.type, "root")
    let calls = 0
    const candidate: typeof parse = (source) => {
      calls++
      return parse(source)
    }
    const plain = "# A heading\n\nExample."
    assert.notEqual(
      compileMarkdown(
        plain,
        "page.md",
        undefined,
        1,
        undefined,
        undefined,
        undefined,
        undefined,
        false,
        undefined,
        candidate,
      ).html,
      compileMarkdown(plain, "page.md").html,
    )
    assert.deepEqual(
      compileMarkdown(
        plain,
        "page.mdx",
        undefined,
        1,
        undefined,
        undefined,
        undefined,
        undefined,
        false,
        undefined,
        candidate,
      ),
      compileMarkdown(plain, "page.mdx"),
    )
    assert.equal(calls, 1)
    const edge = "<foo\\+@bar.example.com>\n"
    assert.deepEqual(
      compileMarkdown(
        edge,
        "page.md",
        undefined,
        1,
        undefined,
        undefined,
        undefined,
        undefined,
        false,
        undefined,
        candidate,
      ),
      compileMarkdown(edge, "page.md"),
    )
  } finally {
    if (env === undefined) delete process.env.DOCS_SDK_MARKDOWN_PARSER
    else process.env.DOCS_SDK_MARKDOWN_PARSER = env
    await rm(root, { recursive: true, force: true })
  }
})
