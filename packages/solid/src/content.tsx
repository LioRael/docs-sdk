import { dynamic, type JSX } from "@solidjs/web"
import { anchorHref, createHeadingBehavior } from "@docs-sdk-dev/web/anchor-navigation"
import { packageInstallCommandParts } from "@docs-sdk-dev/web/code-block"
import { Button } from "@ui-sdk/solid/button"
import { CopyCodeIcon } from "@docs-sdk-dev/solid/internal/copy-icon"
import { Field, FieldLabel, FieldControl } from "@ui-sdk/solid/field"
import { CodeGroup, type ContentTabs } from "./choices.js"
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
export const TypeTable: typeof Table = {
  ...Table,
  Root: (props) => <table data-docs-type-table="" {...props} />,
}
export const Callout = {
  Root(props: { children: JSX.Element; class?: string }) {
    return (
      <aside role="note" data-docs-callout="" class={props.class}>
        {props.children}
      </aside>
    )
  },
  Title: dynamic(() => "strong" as const),
  Content: dynamic(() => "div" as const),
}
export const Steps = {
  Root: (props: Parameters<ElementPart<"ol">>[0]) => <ol data-docs-steps="" {...props} />,
  Item: dynamic(() => "li" as const),
  Title: dynamic(() => "strong" as const),
}
export const Cards = {
  Root: (props: Parameters<ElementPart<"ul">>[0]) => <ul data-docs-cards="" {...props} />,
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
  Root: (props: Parameters<ElementPart<"ul">>[0]) => <ul data-docs-file-list="" {...props} />,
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
    return <a href={anchorHref(props.anchor)}>{props.children}</a>
  },
  CopyTrigger(props: {
    behavior: ReturnType<typeof createHeadingBehavior>
    children: JSX.Element
  }) {
    return (
      <CopyButton
        text={props.behavior.href}
        write={() => props.behavior.copy()}
        copied="Copied"
        failed="Copy failed"
      >
        {props.children}
      </CopyButton>
    )
  },
}
function Command(props: { value: string }) {
  const parts = () => packageInstallCommandParts(props.value)
  return (
    <code data-docs-install-command="">
      {parts().manager && <span data-docs-install-manager="">{parts().manager}</span>}
      {parts().args}
    </code>
  )
}
function CopyCommand(props: {
  value: string
  children?: JSX.Element
  label?: string
  copied?: string
  failed?: string
  write?(value: string): Promise<void>
}) {
  const copied = () => props.copied ?? "Copied"
  const failed = () => props.failed ?? "Copy failed"
  return (
    <>
      {props.children === undefined ? (
        <CopyCodeIcon
          text={props.value}
          label={props.label ?? "Copy command"}
          copied={copied()}
          failed={failed()}
          write={props.write}
        />
      ) : (
        <CopyButton text={props.value} write={props.write} copied={copied()} failed={failed()}>
          {props.children}
        </CopyButton>
      )}
    </>
  )
}
export const PackageInstall: typeof ContentTabs & {
  Command: typeof Command
  CopyTrigger: typeof CopyCommand
} = {
  ...CodeGroup,
  Root: (props) => <CodeGroup.Root {...props} data-docs-package-install="" />,
  Command,
  CopyTrigger: CopyCommand,
}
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
  Endpoint: (props) => <section data-docs-api-endpoint="" {...props} />,
  Parameter: Field,
  Request: (props) => <form {...props} data-docs-api-request="" />,
  Control: FieldControl,
  Response: (props) => <output {...props} data-docs-api-response="" />,
}
