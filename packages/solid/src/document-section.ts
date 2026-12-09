import { dynamic, type JSX } from "@solidjs/web"

const Section = dynamic(() => "section" as const)
const Heading = dynamic(() => "h2" as const)
const Link = dynamic(() => "a" as const)

export function DocumentSectionFrame(props: {
  id: string
  title?: string
  titleHref?: string
  titleLinkEnabled?: boolean
  contextSection?: string
  class?: string
  children: JSX.Element
}) {
  const headingId = () => (props.title ? props.id + "-heading" : undefined)
  return Section({
    get id() {
      return props.id
    },
    get "data-docs-context-section"() {
      return props.contextSection
    },
    get "aria-labelledby"() {
      return headingId()
    },
    get class() {
      return props.class
    },
    get children() {
      return [
        props.title &&
          Heading({
            get id() {
              return headingId()
            },
            get children() {
              return props.titleHref
                ? Link({
                    href: props.titleLinkEnabled === false ? undefined : props.titleHref,
                    "data-docs-heading-anchor": props.titleHref,
                    get children() {
                      return props.title
                    },
                  })
                : props.title
            },
          }),
        props.children,
      ]
    },
  })
}
