import { createComponent, createContext, createSignal, useContext } from "solid-js"
import { dynamic, type JSX } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"

export interface CodeSource {
  value: string
  language?: string
  title?: string
}

export function createCodeBlockBehavior(
  source: () => CodeSource,
  write = (text: string) => navigator.clipboard.writeText(text),
) {
  const [collapsed, setCollapsed] = createSignal(false)
  const [selectedLine, setLine] = createSignal<number | undefined>()
  const lines = () => source().value.split("\n")
  return {
    source,
    lines,
    collapsed,
    setCollapsed,
    selectedLine,
    selectLine(line: number) {
      if (!Number.isInteger(line) || line < 1 || line > lines().length) return false
      setLine(line)
      setCollapsed(false)
      return true
    },
    copy: () => write(source().value),
  }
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
  CopyTrigger(props: { children: JSX.Element; label?: string }) {
    const code = useContext(Code)
    return createComponent(Button, {
      get "aria-label"() {
        return props.label
      },
      get children() {
        return props.children
      },
      onClick: code.copy,
    })
  },
}
