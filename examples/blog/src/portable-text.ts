import { portableTextToMarkdown } from "@portabletext/markdown"
import { DocsError } from "@docs-sdk-dev/core"
import { parseContentMarkdown } from "@docs-sdk-dev/core/content"

/** Read the blog's exported CMS post. The original JSON remains the source of every projected article. */
export function readPortablePost(text: string, source: string, articleUrl: (id: string) => string) {
  const fail = (message: string, field: string): never => {
    throw new DocsError("BLOG_PORTABLE_TEXT", message, { source, field })
  }
  let post: Record<string, unknown> | null
  try {
    post = JSON.parse(text) as Record<string, unknown> | null
  } catch (error) {
    return fail(String(error), "document")
  }
  if (post?._type !== "post" || typeof post._id !== "string" || !/^[\w-][\w.-]*$/.test(post._id))
    return fail("Expected a CMS post with a document ID.", "_id")
  if (!Array.isArray(post.body)) return fail("Expected a Portable Text body.", "body")
  const article = articleUrl(post._id)
  const absoluteArticle = URL.canParse(article) ? new URL(article) : undefined
  function image(value: Record<string, unknown>, field: string) {
    const asset = value.asset
    const srcField =
      value.src !== undefined || asset === undefined ? field + ".src" : field + ".asset.url"
    const src =
      value.src ?? (asset && typeof asset === "object" && "url" in asset ? asset.url : undefined)
    if (typeof src !== "string" || !src.trim())
      return fail("Export a resolved image URL.", srcField)
    if (typeof value.alt !== "string")
      return fail(
        "Expected alternative text; use an empty string for a decorative image.",
        field + ".alt",
      )
    if (value.title !== undefined && typeof value.title !== "string")
      return fail("Expected a text image title.", field + ".title")
    for (const key of ["crop", "hotspot", "caption"]) {
      if (value[key] != null)
        return fail(
          `Export the image with its ${key} applied or projected separately.`,
          field + "." + key,
        )
    }
    if (value.marks !== undefined && !(Array.isArray(value.marks) && value.marks.length === 0))
      return fail("Image marks cannot be projected by this blog.", field + ".marks")
    let target: URL
    try {
      target = new URL(src, absoluteArticle ?? "https://notebook.invalid/")
    } catch {
      return fail("Expected a valid image URL.", srcField)
    }
    if (!["http:", "https:"].includes(target.protocol))
      return fail("Expected an HTTP or HTTPS image URL.", srcField)
    return {
      _type: "image",
      _key: value._key,
      src: absoluteArticle ? target.href : src,
      alt: value.alt,
      title: value.title,
    }
  }

  const references: { id: string; field: string }[] = []
  for (const [index, block] of post.body.entries()) {
    const field = `body[${index}]`
    if (block?._type === "image") {
      post.body[index] = image(block, field)
      continue
    }
    if (block?._type !== "block" || !Array.isArray(block.children))
      return fail("Expected a text block.", field)
    const used = new Set<string>()
    for (const [n, span] of block.children.entries()) {
      if (span?._type === "image") {
        block.children[n] = image(span, `${field}.children[${n}]`)
        continue
      }
      if (
        span?._type !== "span" ||
        typeof span.text !== "string" ||
        (span.marks !== undefined &&
          (!Array.isArray(span.marks) ||
            !span.marks.every((mark: unknown) => typeof mark === "string")))
      )
        return fail("Expected a text span with optional mark names.", `${field}.children[${n}]`)
      for (const mark of span.marks ?? []) used.add(mark)
    }
    if (block.markDefs !== undefined && !Array.isArray(block.markDefs))
      return fail("Expected annotation definitions.", field)
    const keys = new Set<string>()
    const linkKeys = new Set<string>()
    for (const [index, def] of (block.markDefs ?? []).entries()) {
      if (
        typeof def?._key !== "string" ||
        !def._key ||
        keys.has(def._key) ||
        typeof def._type !== "string" ||
        (def._type === "link" && typeof def.href !== "string")
      )
        return fail("Invalid or repeated annotation definition.", field + ".markDefs")
      keys.add(def._key)
      if (def._type === "postReference") {
        const id: unknown = def.post?._ref
        const location = `${field}.markDefs[${index}].post._ref`
        if (def.post?._type !== "reference" || typeof id !== "string" || !/^[\w-][\w.-]*$/.test(id))
          return fail("Expected a referenced post ID.", location)
        if (used.has(def._key)) references.push({ id, field: location })
        // Normalize the in-memory export before the serializer groups adjacent spans and escapes their labels.
        block.markDefs[index] = { _key: def._key as string, _type: "link", href: articleUrl(id) }
      }
      if (block.markDefs[index]._type === "link") linkKeys.add(def._key)
    }
    for (const [index, span] of block.children.entries()) {
      if ((span.marks ?? []).filter((mark: string) => linkKeys.has(mark)).length > 1)
        return fail(
          "A text span can have only one link destination.",
          `${field}.children[${index}].marks`,
        )
    }
  }
  const markdown = portableTextToMarkdown(post.body, {
    onDegradation({ message, degradations }) {
      fail(message, "body " + JSON.stringify(degradations[0]?.path ?? []))
    },
  })
  return {
    references,
    id: post._id as string,
    meta: { ...post, draft: post._id.startsWith("drafts.") ? true : post.draft } as Record<
      string,
      unknown
    >,
    blocks: parseContentMarkdown(markdown).content.blocks,
  }
}
