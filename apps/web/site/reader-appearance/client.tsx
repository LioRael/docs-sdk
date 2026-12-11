import { createSignal } from "solid-js"
import { defaultSelectorStyle, key, selectorStyle, settingsIconPath } from "./preferences.js"
import "./reader-appearance.css"

const attrs = [
  "data-docs-header",
  "data-docs-footer",
  "data-docs-mobile-footer",
  selectorStyle,
  "data-docs-footer-agent-resources",
  "data-docs-sections",
  "data-docs-appearance-placement",
] as const
export type Choices = {
  theme?: "islands" | "uisdk"
  pageHeader?: boolean
  footer?: boolean
  group?: boolean
  sections?: "horizontal" | "vertical"
}
function read(storage: Storage): Choices {
  try {
    const stored: unknown = JSON.parse(storage.getItem(key) ?? "null")
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {}
    const value = stored as Record<string, unknown>
    return {
      theme: value.theme === "islands" || value.theme === "uisdk" ? value.theme : undefined,
      pageHeader: typeof value.pageHeader === "boolean" ? value.pageHeader : undefined,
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
    theme: "Theme preset",
    scheme: "Color mode",
    system: "System",
    light: "Light",
    dark: "Dark",
    header: "Page header",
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
    theme: "主题预设",
    scheme: "配色",
    system: "跟随系统",
    light: "浅色",
    dark: "深色",
    header: "顶部页眉",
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
const chromeLoads = new WeakMap<Document, Promise<void>>()

export function mountTheme(document: Document, signal: AbortSignal) {
  const root = document.documentElement
  if (signal.aborted || !root.hasAttribute("data-docs-islands-theme")) return
  if (!document.querySelector('[data-docs-plugin="reader-appearance"]')) return
  const appearance = document.querySelector("[data-docs-appearance][data-docs-appearance-select]")
  if (!appearance || appearance.querySelector("[data-official-reader-settings]")) return

  const initial =
    defaults.get(document) ??
    attrs.map((name) => (name === selectorStyle ? defaultSelectorStyle : root.getAttribute(name)))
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
  appearance.append(host)
  const set = (index: number, value: string | null) => {
    const name = attrs[index]!
    if (value === null) root.removeAttribute(name)
    else root.setAttribute(name, value)
  }
  // Keep optional chrome CSS off the default reading path. A loaded link persists across soft navigation.
  const loadChrome = () => {
    if (document.querySelector('link[rel="stylesheet"][data-docs-chrome-style]'))
      return Promise.resolve()
    const hint = document.querySelector<HTMLLinkElement>("link[data-docs-chrome-style]")
    if (!hint) return Promise.resolve()
    const current = chromeLoads.get(document)
    if (current) return current
    const next = new Promise<void>((resolve, reject) => {
      const link = document.createElement("link")
      link.rel = "stylesheet"
      link.href = hint.href
      link.onload = () => resolve()
      link.onerror = () => {
        link.remove()
        chromeLoads.delete(document)
        reject(new Error("Could not load optional reading layout styles."))
      }
      hint.after(link)
    })
    chromeLoads.set(document, next)
    return next
  }
  let application = 0
  const applyWhenReady = (value: Choices) => {
    const request = ++application
    const applySettings = () => {
      applySelectorStyle(value.group)
      apply(value)
    }
    if (
      value.pageHeader === undefined &&
      value.footer === undefined &&
      !value.group &&
      value.sections !== "vertical"
    ) {
      applySettings()
      return
    }
    void loadChrome()
      .then(() => {
        if (!signal.aborted && request === application) applySettings()
      })
      .catch((error: unknown) => console.error("Could not update the reading layout.", error))
  }
  const applySelectorStyle = (group: Choices["group"]) => {
    const style = group === undefined ? initial[3]! : group ? "group" : "separate"
    if (root.getAttribute(selectorStyle) !== style) set(3, style)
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
      value.pageHeader === undefined
        ? initial[0]!
        : value.pageHeader
          ? "top"
          : initial[0] === "top"
            ? "sidebar"
            : initial[0]!,
    )
    for (const index of [1, 2])
      set(index, value.footer === undefined ? initial[index]! : value.footer ? "fixed" : "hidden")
    set(4, value.footer ? "on" : initial[4]!)
    set(5, value.sections ?? initial[5]!)
    set(6, value.footer ? "outline" : initial[6]!)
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
    applyWhenReady(settings())
  }
  media.addEventListener("change", updateViewport, { signal })
  const update = (value: Choices, reset = false) => {
    applyWhenReady(value)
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
      applyWhenReady(value)
      setSettings(value)
    },
    { signal },
  )
  applyWhenReady(settings())

  // The native launcher keeps the optional popover and its controls off the reading path.
  const launcher = document.createElement("button")
  launcher.className = "reader-settings-trigger"
  launcher.dataset.slot = "popover-trigger"
  launcher.type = "button"
  launcher.setAttribute("aria-label", text.trigger)
  launcher.setAttribute("aria-haspopup", "dialog")
  launcher.setAttribute("aria-expanded", "false")
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg")
  icon.setAttribute("viewBox", "0 0 20 20")
  icon.setAttribute("width", "14")
  icon.setAttribute("height", "14")
  icon.setAttribute("fill", "none")
  icon.setAttribute("stroke", "currentColor")
  icon.setAttribute("stroke-width", "1.5")
  icon.setAttribute("stroke-linecap", "round")
  icon.setAttribute("aria-hidden", "true")
  const path = document.createElementNS(icon.namespaceURI!, "path")
  path.setAttribute("d", settingsIconPath)
  icon.append(path)
  const label = document.createElement("span")
  label.dataset.docsAppearanceLabel = ""
  label.textContent = text.trigger
  launcher.append(icon, label)
  host.append(launcher)
  let dispose: (() => void) | undefined
  const loadPanel = () => import("./panel.jsx")
  for (const event of ["pointerenter", "pointerdown", "focus"] as const)
    launcher.addEventListener(event, () => void loadPanel().catch(() => {}), { once: true, signal })
  launcher.addEventListener(
    "click",
    async () => {
      if (launcher.hasAttribute("aria-busy")) return
      launcher.setAttribute("aria-busy", "true")
      try {
        const { openReaderPanel } = await loadPanel()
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
      host.remove()
      tokens.remove()
      apply({})
    },
    { once: true },
  )
}
