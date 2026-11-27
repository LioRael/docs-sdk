import { portableTextToMarkdown } from "@portabletext/markdown"
import { DocsError } from "@docs-sdk-dev/core"
import { parseContentMarkdown } from "@docs-sdk-dev/core/content"

/** Read the blog's exported CMS post. The original JSON remains the source of every projected article. */
export function readPortablePost(text: string, source: string) {
  const fail = (message: string, field: string): never => {
    throw new DocsError("BLOG_PORTABLE_TEXT", message, { source, field })
  }
  let post
  try { post = JSON.parse(text) } catch (error) { return fail(String(error), "document") }
  if (post?._type !== "post" || typeof post._id !== "string" || !/^[\w-][\w.-]*$/.test(post._id))
    return fail("Expected a CMS post with a document ID.", "_id")
  if (!Array.isArray(post.body)) return fail("Expected a Portable Text body.", "body")
  for (const [index, block] of post.body.entries()) {
    const field = `body[${index}]`
    if (block?._type !== "block" || !Array.isArray(block.children)) return fail("Expected a text block.", field)
    for (const [n, span] of block.children.entries()) {
      if (span?._type !== "span" || typeof span.text !== "string" || span.marks !== undefined &&
        (!Array.isArray(span.marks) || !span.marks.every((mark: unknown) => typeof mark === "string")))
        return fail("Expected a text span with optional mark names.", `${field}.children[${n}]`)
    }
    if (block.markDefs !== undefined && !Array.isArray(block.markDefs)) return fail("Expected annotation definitions.", field)
    const keys = new Set<string>()
    for (const def of block.markDefs ?? []) {
      if (typeof def?._key !== "string" || !def._key || keys.has(def._key) || typeof def._type !== "string" ||
        def._type === "link" && typeof def.href !== "string") return fail("Invalid or repeated annotation definition.", field + ".markDefs")
      keys.add(def._key)
    }
  }
  const markdown = portableTextToMarkdown(post.body, { onDegradation({ message, degradations }) {
    fail(message, "body " + JSON.stringify(degradations[0]?.path ?? []))
  } })
  return { id: post._id as string, meta: { ...post, draft: post._id.startsWith("drafts.") ? true : post.draft } as Record<string, unknown>,
    blocks: parseContentMarkdown(markdown).content.blocks }
}
