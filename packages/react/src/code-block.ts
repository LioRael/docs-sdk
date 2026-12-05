"use client"

import {
  createContext,
  createElement,
  useContext,
  useSyncExternalStore,
  type ReactNode,
} from "react"
import { Button } from "@ui-sdk/react/button"
import { createCodeBlockStore } from "@docs-sdk-dev/web/code-block"
import { CopyButton } from "./copy.js"

export {
  createCodeBlockStore as createCodeBlockBehavior,
  type CodeSource,
} from "@docs-sdk-dev/web/code-block"

type Behavior = ReturnType<typeof createCodeBlockStore>
type PartProps = { children?: ReactNode; className?: string }
const Code = createContext<Behavior | null>(null)
function useCode() {
  const code = useContext(Code)
  if (!code) throw new Error("CodeBlock parts require CodeBlock.Root.")
  return code
}

export const CodeBlock = {
  Root({ behavior, children, className }: PartProps & { behavior: Behavior }): ReactNode {
    return createElement(
      Code.Provider,
      { value: behavior },
      createElement(
        "figure",
        { className, "data-docs-code-frame": "", "data-docs-native-code": "" },
        children,
      ),
    )
  },
  Header(props: PartProps): ReactNode {
    return createElement("figcaption", props)
  },
  Title(): ReactNode {
    return useCode().source().title
  },
  Language(): ReactNode {
    return useCode().source().language
  },
  Viewport({ className, children }: PartProps): ReactNode {
    const code = useCode()
    const { collapsed } = useSyncExternalStore(code.subscribe, code.snapshot, code.snapshot)
    return createElement("pre", { hidden: collapsed, className }, children)
  },
  Content(): ReactNode {
    return createElement("code", null, useCode().source().value)
  },
  LineNumbers(): ReactNode {
    return createElement(
      "span",
      { "aria-hidden": true },
      useCode()
        .lines()
        .map((_, index) => index + 1)
        .join("\n"),
    )
  },
  Line({ number, className, children }: PartProps & { number: number }): ReactNode {
    const code = useCode()
    const { selectedLine } = useSyncExternalStore(code.subscribe, code.snapshot, code.snapshot)
    return createElement(
      "span",
      { className, "data-line": number, "data-selected": selectedLine === number ? "" : undefined },
      children ?? code.lines()[number - 1],
    )
  },
  CollapseTrigger({ children, label }: { children: ReactNode; label?: string }): ReactNode {
    const code = useCode()
    const { collapsed } = useSyncExternalStore(code.subscribe, code.snapshot, code.snapshot)
    return createElement(
      Button,
      {
        "aria-label": label,
        "aria-expanded": !collapsed,
        onClick: () => code.setCollapsed(!collapsed),
      },
      children,
    )
  },
  CopyTrigger({ children, className, label }: PartProps & { label?: string }): ReactNode {
    const code = useCode()
    return createElement(
      CopyButton,
      {
        text: code.source().value,
        className,
        "aria-label": label,
        copied: "Copied",
        failed: "Copy failed",
        write: code.write,
      },
      children,
    )
  },
}
