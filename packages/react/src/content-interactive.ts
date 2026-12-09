"use client"

import { createElement, useEffect, useRef, type ComponentProps, type ReactNode } from "react"
import { packageInstallCommandParts } from "@docs-sdk-dev/web/code-block"
import { Button } from "@ui-sdk/react/button"
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogClose,
  createDialogController,
} from "@ui-sdk/react/dialog"
import { Field, FieldControl, FieldLabel } from "@ui-sdk/react/field"
import {
  Tree,
  TreeGroup,
  TreeItem,
  TreeItemLabel,
  TreeItemIndicator,
  createTreeController,
} from "@ui-sdk/react/tree"
import { CodeGroup, type ContentTabs } from "./choices.js"
import { CopyButton, CopyCode } from "./copy.js"
import { CodeBlock } from "./code-block.js"
import { Playground as PlaygroundView } from "./playground.js"
import type { ImageZoomLabels } from "@docs-sdk-dev/web/image-zoom"
import type { createHeadingBehavior } from "@docs-sdk-dev/web/anchor-navigation"
import { Heading as StaticHeading } from "./content-primitives.js"

type CopyTriggerProps = Omit<
  ComponentProps<typeof CopyButton>,
  "text" | "copied" | "failed" | "write"
> & {
  copied?: string
  failed?: string
}

export const Heading = {
  ...StaticHeading,
  CopyTrigger({
    behavior,
    copied = "Copied",
    failed = "Copy failed",
    ...props
  }: CopyTriggerProps & {
    behavior: ReturnType<typeof createHeadingBehavior>
  }): ReactNode {
    return createElement(CopyButton, {
      ...props,
      text: behavior.href,
      copied,
      failed,
      write: behavior.copy,
    })
  },
}

type InstallCommandProps = Omit<ComponentProps<"code">, "children"> & { value: string }
type InstallCopyProps = CopyTriggerProps & {
  value: string
  label?: string
  write?(value: string): Promise<void>
}

export const PackageInstall: typeof ContentTabs & {
  Command(props: InstallCommandProps): ReactNode
  CopyTrigger(props: InstallCopyProps): ReactNode
} = {
  ...CodeGroup,
  Root<A extends string>(props: ComponentProps<typeof ContentTabs.Root<A>>) {
    return createElement(CodeGroup.Root<A>, {
      ...props,
      ...{ "data-docs-package-install": "" },
    })
  },
  Command({ value, ...props }) {
    const { manager, args } = packageInstallCommandParts(value)
    return createElement(
      "code",
      { "data-docs-install-command": "", ...props },
      manager ? createElement("span", { "data-docs-install-manager": "" }, manager) : null,
      args,
    )
  },
  CopyTrigger({
    value,
    label = "Copy command",
    write,
    copied = "Copied",
    failed = "Copy failed",
    ...props
  }) {
    return props.children === undefined
      ? createElement(CopyCode, { text: value, label, copied, failed, write, icon: true })
      : createElement(CopyButton, { ...props, text: value, copied, failed, write })
  },
}

export const FileTree = {
  Root: Tree,
  Node: TreeItem,
  Label: TreeItemLabel,
  Indicator: TreeItemIndicator,
  Children: TreeGroup,
}
function ZoomImage({
  labels,
  ...props
}: ComponentProps<"img"> & { labels?: ImageZoomLabels }): ReactNode {
  const host = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const scope = host.current
    if (!scope) return
    const lifetime = new AbortController()
    void import("@docs-sdk-dev/web/image-zoom").then(({ mountImageZoom }) =>
      mountImageZoom(
        lifetime.signal,
        labels ?? { enlargeImage: "Enlarge image", closeImage: "Close image" },
        scope,
      ),
    )
    return () => lifetime.abort()
  }, [labels, props.alt])
  return createElement(
    "span",
    { ref: host, className: "docs-image-zoom", "data-docs-image-zoom": "" },
    createElement("img", props),
  )
}

export const MediaZoom: {
  Image: typeof ZoomImage
  Root: typeof Dialog
  Trigger: typeof DialogTrigger
  Preview: typeof DialogContent
  Title: typeof DialogTitle
  Close: typeof DialogClose
} = {
  Image: ZoomImage,
  Root: Dialog,
  Trigger: DialogTrigger,
  Preview: DialogContent,
  Title: DialogTitle,
  Close: DialogClose,
}
export {
  createTreeController as createFileTreeBehavior,
  createDialogController as createMediaZoomBehavior,
}

export const Playground = {
  Root: PlaygroundView,
  Preview(props: ComponentProps<"div">): ReactNode {
    return createElement("div", props)
  },
  Control: Field,
  Label: FieldLabel,
  Input: FieldControl,
  Source: CodeBlock,
  Reset: Button,
}

export const ApiReference = {
  Endpoint(props: ComponentProps<"section">): ReactNode {
    return createElement("section", { "data-docs-api-endpoint": "", ...props })
  },
  Parameter: Field,
  Label: FieldLabel,
  Request(props: ComponentProps<"form">): ReactNode {
    return createElement("form", { ...props, ...{ "data-docs-api-request": "" } })
  },
  Control: FieldControl,
  Response(props: ComponentProps<"output">): ReactNode {
    return createElement("output", { ...props, ...{ "data-docs-api-response": "" } })
  },
}
