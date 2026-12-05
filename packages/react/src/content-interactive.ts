"use client"

import { createElement, type ComponentProps, type ReactNode } from "react"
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
import { ContentTabs } from "./choices.js"
import { CopyButton } from "./copy.js"
import { CodeBlock } from "./code-block.js"
import { Playground as PlaygroundView } from "./playground.js"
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
type InstallCopyProps = CopyTriggerProps & { value: string; write?(value: string): Promise<void> }

export const PackageInstall: typeof ContentTabs & {
  Command(props: InstallCommandProps): ReactNode
  CopyTrigger(props: InstallCopyProps): ReactNode
} = {
  ...ContentTabs,
  Command({ value, ...props }) {
    return createElement("code", props, value)
  },
  CopyTrigger({ value, write, copied = "Copied", failed = "Copy failed", ...props }) {
    return createElement(CopyButton, { ...props, text: value, copied, failed, write })
  },
}

export const FileTree = {
  Root: Tree,
  Node: TreeItem,
  Label: TreeItemLabel,
  Indicator: TreeItemIndicator,
  Children: TreeGroup,
}
export const MediaZoom: {
  Root: typeof Dialog
  Trigger: typeof DialogTrigger
  Preview: typeof DialogContent
  Title: typeof DialogTitle
  Close: typeof DialogClose
} = {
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
    return createElement("form", props)
  },
  Control: FieldControl,
  Response(props: ComponentProps<"output">): ReactNode {
    return createElement("output", props)
  },
}
