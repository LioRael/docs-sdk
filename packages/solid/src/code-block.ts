import { createComponent, createContext, createSignal, useContext } from "solid-js"
import { dynamic, type JSX } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"

import { createCodeBlockStore, type CodeSource } from "@docs-sdk-dev/web/code-block"
import { CopyButton } from "./copy.js"

export type { CodeSource } from "@docs-sdk-dev/web/code-block"

export function createCodeBlockBehavior(
  source: () => CodeSource,
  write = (text: string) => navigator.clipboard.writeText(text),
) {
  const store = createCodeBlockStore(source, write)
  const [state, setState] = createSignal(store.snapshot())
  store.subscribe(() => setState(store.snapshot()))
  return { ...store, collapsed: () => state().collapsed, selectedLine: () => state().selectedLine }
}

const Code = createContext<ReturnType<typeof createCodeBlockBehavior>>()
type WithChildren = { children?: JSX.Element; class?: string }
export const CodeBlock = {
  Root(props: WithChildren & { behavior: ReturnType<typeof createCodeBlockBehavior> }) {
    return createComponent(Code, {
      get value() {
        return props.behavior
      },
      get children() {
        return dynamic(() => "figure" as const)({
          "data-docs-code-frame": "",
          "data-docs-native-code": "",
          get class() {
            return props.class
          },
          get children() {
            return props.children
          },
        })
      },
    })
  },
  Header: dynamic(() => "figcaption" as const),
  Title() {
    return useContext(Code).source().title
  },
  Language() {
    return useContext(Code).source().language
  },
  Viewport(props: WithChildren) {
    const code = useContext(Code)
    return dynamic(() => "pre" as const)({
      get hidden() {
        return code.collapsed()
      },
      get class() {
        return props.class
      },
      get children() {
        return props.children
      },
    })
  },
  Content() {
    const code = useContext(Code)
    return dynamic(() => "code" as const)({
      get children() {
        return code.source().value
      },
    })
  },
  LineNumbers() {
    const code = useContext(Code)
    return dynamic(() => "span" as const)({
      "aria-hidden": "true",
      get children() {
        return code
          .lines()
          .map((_, i) => i + 1)
          .join("\n")
      },
    })
  },
  Line(props: WithChildren & { number: number }) {
    const code = useContext(Code)
    return dynamic(() => "span" as const)({
      get "data-line"() {
        return props.number
      },
      get "data-selected"() {
        return code.selectedLine() === props.number ? "" : undefined
      },
      get children() {
        return props.children ?? code.lines()[props.number - 1]
      },
    })
  },
  CollapseTrigger(props: { children: JSX.Element; label?: string }) {
    const code = useContext(Code)
    return createComponent(Button, {
      get "aria-label"() {
        return props.label
      },
      get "aria-expanded"() {
        return code.collapsed() ? "false" : "true"
      },
      get children() {
        return props.children
      },
      onClick: () => code.setCollapsed(!code.collapsed()),
    })
  },
  CopyTrigger(props: { children: JSX.Element; className?: string; label?: string }) {
    const code = useContext(Code)
    return createComponent(CopyButton, {
      get text() {
        return code.source().value
      },
      get class() {
        return props.className
      },
      get "aria-label"() {
        return props.label
      },
      get children() {
        return props.children
      },
      copied: "Copied",
      failed: "Copy failed",
      write: code.write,
    })
  },
}
