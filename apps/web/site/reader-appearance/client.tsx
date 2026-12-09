import { createSignal } from "solid-js"
import "./reader-appearance.css"

const key = "docs-sdk:official-reader-appearance:v1"
const attrs = [
  "data-docs-header",
  "data-docs-footer",
  "data-docs-mobile-footer",
  "data-docs-selector-style",
  "data-docs-footer-agent-resources",
  "data-docs-sections",
] as const
export type Choices = {
  theme?: "islands" | "uisdk"
  header?: boolean
  footer?: boolean
  group?: boolean
  sections?: "horizontal" | "vertical"
}
function read(storage: Storage): Choices {
  try {
    const value = JSON.parse(storage.getItem(key) ?? "null")
    if (!value || typeof value !== "object") return {}
    return {
      theme: value.theme === "islands" || value.theme === "uisdk" ? value.theme : undefined,
      header: typeof value.header === "boolean" ? value.header : undefined,
      footer: typeof value.footer === "boolean" ? value.footer : undefined,
      group: typeof value.group === "boolean" ? value.group : undefined,
      sections:
        value.sections === "horizontal" || value.sections === "vertical"
          ? value.sections
          : undefined,
    }
  } catch {
    return {}
  }
}

function preferences() {
  try {
    return read(window.localStorage)
  } catch {
    return {}
  }
}

const copy = {
  en: {
    title: "Reading settings",
    trigger: "Appearance",
    description: "Preview changes on this device.",
    theme: "Theme",
    header: "Header",
    footer: "Footer",
    group: "Group dimension selectors",
    sections: "Section navigation",
    horizontal: "Horizontal",
    vertical: "Vertical",
    sectionsHint: "In the sidebar or mobile menu",
    reset: "Reset",
    close: "Close settings",
  },
  zh: {
    title: "阅读设置",
    trigger: "外观",
    description: "只影响此设备上的阅读外观。",
    theme: "主题",
    header: "页眉",
    footer: "页脚",
    group: "维度选择器分组",
    sections: "二级导航",
    horizontal: "横排",
    vertical: "竖排",
    sectionsHint: "应用于侧栏和手机菜单",
    reset: "恢复默认",
    close: "关闭设置",
  },
}

export type Labels = (typeof copy)["en"]

const defaults = new WeakMap<Document, readonly (string | null)[]>()

export function mountTheme(document: Document, signal: AbortSignal) {
  const root = document.documentElement
  if (signal.aborted || !root.hasAttribute("data-docs-islands-theme")) return
  if (!document.querySelector('[data-docs-plugin="reader-appearance"]')) return
  if (document.querySelector("[data-official-reader-settings]")) return

  const initial = defaults.get(document) ?? attrs.map((name) => root.getAttribute(name))
  defaults.set(document, initial)
  const text = root.lang.toLowerCase().startsWith("zh") ? copy.zh : copy.en
  const host = document.createElement("div")
  host.dataset.officialReaderSettings = ""
  const tokens = document.createElement("style")
  let tokenLoad: Promise<void> | undefined
  const loadTokens = () =>
    (tokenLoad ??= import("./tokens.js").then(({ swatchCss }) => {
      if (signal.aborted) return
      tokens.textContent = swatchCss
      document.head.append(tokens)
    }))
  document.body.append(host)
  const footerSlot = document.querySelector<HTMLElement>(
    'body > .site-footer [data-docs-appearance-location="footer"]',
  )
  const footerHost = document.createElement("div")
  footerHost.className = "reader-footer-theme"
  footerHost.hidden = true
  footerSlot?.prepend(footerHost)
  let disposeFooter: (() => void) | undefined
  let footerLoad: Promise<void> | undefined
  const refreshFooter = (show: boolean) => {
    footerHost.hidden = !show
    if (!show || !footerSlot || disposeFooter || footerLoad || signal.aborted) return
    footerLoad = import("./panel.jsx")
      .then(({ mountFooterTheme }) => {
        if (!signal.aborted && !footerHost.hidden)
          disposeFooter = mountFooterTheme(footerHost, text, settings, update)
      })
      .catch((error: unknown) => console.error("Could not load footer appearance.", error))
      .finally(() => {
        footerLoad = undefined
      })
  }
  const set = (index: number, value: string | null) => {
    const name = attrs[index]!
    if (value === null) root.removeAttribute(name)
    else root.setAttribute(name, value)
  }
  const apply = (value: Choices) => {
    if (value.theme === "uisdk") {
      root.dataset.docsReaderTheme = "uisdk"
      void loadTokens().catch((error: unknown) =>
        console.error("Could not load appearance tokens.", error),
      )
    } else delete root.dataset.docsReaderTheme
    set(
      0,
      value.header === undefined
        ? initial[0]!
        : value.header
          ? initial[0] === "hidden"
            ? "top"
            : initial[0]!
          : "hidden",
    )
    for (const index of [1, 2])
      set(index, value.footer === undefined ? initial[index]! : value.footer ? "fixed" : "hidden")
    set(3, value.group === undefined ? initial[3]! : value.group ? "group" : "separate")
    set(4, value.footer ? "on" : initial[4]!)
    set(5, value.sections ?? initial[5]!)
    const showFooter = value.footer ?? visibleFooter()
    root.toggleAttribute("data-docs-reader-footer", showFooter)
    refreshFooter(showFooter)
  }
  const visibleFooter = () => {
    const value = initial[matchMedia("(width <= 760px)").matches ? 2 : 1]
    return value === "fixed" || value === "scroll"
  }
  const [settings, setSettings] = createSignal<Choices>(preferences())
  const [mobile, setMobile] = createSignal(matchMedia("(width <= 760px)").matches)
  const footerVisible = () => {
    const defaultsToVisible = ["fixed", "scroll"].includes(initial[mobile() ? 2 : 1] ?? "")
    return settings().footer ?? defaultsToVisible
  }
  const media = matchMedia("(width <= 760px)")
  const updateViewport = () => {
    setMobile(media.matches)
    apply(settings())
  }
  media.addEventListener("change", updateViewport, { signal })
  const update = (value: Choices, reset = false) => {
    apply(value)
    setSettings(value)
    try {
      if (reset) localStorage.removeItem(key)
      else localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // Preview remains available when browser storage is disabled.
    }
  }
  window.addEventListener(
    "storage",
    (event) => {
      if (event.key !== key && event.key !== null) return
      const value = preferences()
      apply(value)
      setSettings(value)
    },
    { signal },
  )
  apply(settings())

  // The native launcher keeps the optional popover and its controls off the reading path.
  const launcher = document.createElement("button")
  launcher.className = "reader-settings-trigger"
  launcher.type = "button"
  launcher.setAttribute("aria-haspopup", "dialog")
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg")
  icon.setAttribute("viewBox", "0 0 20 20")
  icon.setAttribute("width", "17")
  icon.setAttribute("height", "17")
  icon.setAttribute("fill", "none")
  icon.setAttribute("stroke", "currentColor")
  icon.setAttribute("stroke-width", "1.5")
  icon.setAttribute("stroke-linecap", "round")
  icon.setAttribute("aria-hidden", "true")
  const path = document.createElementNS(icon.namespaceURI!, "path")
  path.setAttribute("d", "M3 5h5m3 0h6M3 10h9m3 0h2M3 15h3m3 0h8M8 3v4m4 1v4m-6 1v4")
  icon.append(path)
  launcher.append(icon, document.createTextNode(text.trigger))
  host.append(launcher)
  let dispose: (() => void) | undefined
  launcher.addEventListener(
    "click",
    async () => {
      if (launcher.hasAttribute("aria-busy")) return
      launcher.setAttribute("aria-busy", "true")
      try {
        const { openReaderPanel } = await import("./panel.jsx")
        if (signal.aborted) return
        launcher.remove()
        dispose = openReaderPanel(host, text, initial, settings, mobile, update, footerVisible)
      } catch (error) {
        if (!signal.aborted) {
          host.append(launcher)
          console.error("Could not open reading settings.", error)
        }
      } finally {
        launcher.removeAttribute("aria-busy")
      }
    },
    { signal },
  )
  signal.addEventListener(
    "abort",
    () => {
      dispose?.()
      disposeFooter?.()
      footerHost.remove()
      host.remove()
      tokens.remove()
      apply({})
    },
    { once: true },
  )
}
