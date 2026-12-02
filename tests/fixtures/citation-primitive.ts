import { createHeadingBehavior, Heading } from "@docs-sdk-dev/solid/content"

/** This consumer owns citation formatting. The SDK resolves the link and exposes a writer port. */
export function createCitation(
  title: string,
  anchor: string,
  page: () => URL,
  write: (citation: string) => Promise<void>,
) {
  return createHeadingBehavior(anchor, page, (url) => write(title + " — " + url))
}

/** An independently composed host primitive can stay entirely outside the semantic extension registry. */
export function SectionCitation(props: { title: string; behavior: ReturnType<typeof createCitation> }) {
  return Heading.Root({
    depth: 3,
    anchor: props.behavior.anchor,
    get children() {
      return [props.title, Heading.CopyTrigger({ behavior: props.behavior, children: "Copy citation" })]
    },
  })
}
