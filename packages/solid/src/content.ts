import { createComponent } from "solid-js"
import { dynamic, type JSX } from "@solidjs/web"
import { anchorHref, createHeadingBehavior } from "@docs-sdk-dev/web/anchor-navigation"
import { Button } from "@ui-sdk/solid/button"
import { Field, FieldLabel, FieldControl } from "@ui-sdk/solid/field"
import { ContentTabs } from "./choices.js"
import { CodeBlock } from "./code-block.js"
import { CopyButton } from "./copy.js"

export {
  Content,
  useNativePage,
  type NativeContent,
  type NativeContentProps,
  type NativePageProps,
} from "./native-page.js"
export { CodeBlock, createCodeBlockBehavior, type CodeSource } from "./code-block.js"
export * from "./choices.js"
export {
  createReferenceBehavior,
  classifyLink,
  type ReferenceTarget,
  type ResolvedReference,
} from "@docs-sdk-dev/web/reference"
export { createPlaygroundBehavior } from "./playground.js"
export {
  createApiRequestBehavior,
  buildRequest,
  initialValues,
  parameterKey,
  credentialKey,
} from "./api-request.js"

export const Table = {
  Root: dynamic(() => "table" as const),
  Header: dynamic(() => "thead" as const),
  Body: dynamic(() => "tbody" as const),
  Row: dynamic(() => "tr" as const),
  Cell: dynamic(() => "td" as const),
  HeaderCell: dynamic(() => "th" as const),
}
export const TypeTable = Table
export const Callout = {
  Root(props: { children: JSX.Element; class?: string }) {
    return dynamic(() => "aside" as const)({
      role: "note",
      get class() {
        return props.class
      },
      get children() {
        return props.children
      },
    })
  },
  Title: dynamic(() => "strong" as const),
  Content: dynamic(() => "div" as const),
}
export const Steps = {
  Root: dynamic(() => "ol" as const),
  Item: dynamic(() => "li" as const),
  Title: dynamic(() => "strong" as const),
}
export const Cards = {
  Root: dynamic(() => "ul" as const),
  Item: dynamic(() => "li" as const),
  Link: dynamic(() => "a" as const),
}
type ElementPart<Tag extends keyof JSX.IntrinsicElements> = ReturnType<typeof dynamic<Tag>>

export const Media = {
  Root: dynamic(() => "figure" as const),
  Caption: dynamic(() => "figcaption" as const),
  Image: dynamic(() => "img" as const),
  Audio: dynamic(() => "audio" as const),
  Video: dynamic(() => "video" as const),
}
export const Reference = { Link: dynamic(() => "a" as const) }
export const FileList = {
  Root: dynamic(() => "ul" as const),
  Node: dynamic(() => "li" as const),
  Branch: dynamic(() => "details" as const),
  Label: dynamic(() => "summary" as const),
  Children: dynamic(() => "ul" as const),
}

export { createHeadingBehavior }
export const Heading = {
  Root(props: { depth: 1 | 2 | 3 | 4 | 5 | 6; anchor: string; children: JSX.Element }) {
    return dynamic(() => `h${props.depth}` as const)({
      get id() {
        return props.anchor
      },
      get children() {
        return props.children
      },
    })
  },
  Anchor(props: { anchor: string; children: JSX.Element }) {
    return dynamic(() => "a" as const)({
      get href() {
        return anchorHref(props.anchor)
      },
      get children() {
        return props.children
      },
    })
  },
  CopyTrigger(props: {
    behavior: ReturnType<typeof createHeadingBehavior>
    children: JSX.Element
  }) {
    return createComponent(CopyButton, {
      get text() {
        return props.behavior.href
      },
      write: () => props.behavior.copy(),
      copied: "Copied",
      failed: "Copy failed",
      get children() {
        return props.children
      },
    })
  },
}
function Command(props: { value: string }) {
  return dynamic(() => "code" as const)({
    get children() {
      return props.value
    },
  })
}
function CopyCommand(props: {
  value: string
  children: JSX.Element
  write?(value: string): Promise<void>
}) {
  return createComponent(CopyButton, {
    get text() {
      return props.value
    },
    get write() {
      return props.write
    },
    copied: "Copied",
    failed: "Copy failed",
    get children() {
      return props.children
    },
  })
}
export const PackageInstall: typeof ContentTabs & {
  Command: typeof Command
  CopyTrigger: typeof CopyCommand
} = { ...ContentTabs, Command, CopyTrigger: CopyCommand }
export const Playground: {
  Preview: ElementPart<"div">
  Control: typeof Field
  Label: typeof FieldLabel
  Input: typeof FieldControl
  Source: typeof CodeBlock
  Reset: typeof Button
} = {
  Preview: dynamic(() => "div" as const),
  Control: Field,
  Label: FieldLabel,
  Input: FieldControl,
  Source: CodeBlock,
  Reset: Button,
}
export const ApiReference: {
  Endpoint: ElementPart<"section">
  Parameter: typeof Field
  Request: ElementPart<"form">
  Control: typeof FieldControl
  Response: ElementPart<"output">
} = {
  Endpoint: dynamic(() => "section" as const),
  Parameter: Field,
  Request: dynamic(() => "form" as const),
  Control: FieldControl,
  Response: dynamic(() => "output" as const),
}
