import { defineThemePlugin } from "@docs-sdk-dev/site/theme-plugins"
import { staticRegion } from "@docs-sdk-dev/solid/theme"
import { ReaderSettingsLauncher } from "./launcher.js"
import { applyLayout, attrs, key, needsChrome, read } from "./preferences.js"

// A parser-inserted stylesheet blocks the first paint only for saved layouts that need it.
const prepareLayout = `try {
  const root = document.documentElement, names = ${JSON.stringify(attrs)}
  const value = (${read.toString()})(localStorage, "${key}")
  const initial = names.map(name => root.getAttribute(name))
  document.currentScript.dataset.defaults = JSON.stringify(initial)
  if ((${needsChrome.toString()})(value)) {
    const link = document.querySelector("[data-docs-chrome-style]")
    if (link) document.write(link.outerHTML.replace("<link", "<link rel=stylesheet"))
  }
  ;(${applyLayout.toString()})(root, names, initial, value)
} catch {}`

export default defineThemePlugin({
  theme: {
    slots: {
      "document.head": staticRegion(() => (
        <>
          <script data-docs-plugin="reader-appearance" innerHTML={prepareLayout} />
          <style>{`
:where(html[data-docs-preset="default"]:not([data-docs-appearance-placement="hidden"]))
  [data-docs-appearance-select]:not([hidden]):has(> [data-official-reader-settings]) {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.reader-settings-trigger {
  display: inline-flex;
  align-items: center;
}
          `}</style>
        </>
      )),
      "footer.appearance": staticRegion((props) => (
        <>
          {props.children}
          <ReaderSettingsLauncher locale={props.locale} hidden />
          <script
            innerHTML={`{
            const host = document.currentScript.previousElementSibling
            const controls = document.querySelector("[data-docs-appearance-select]")
            if (controls) { controls.append(host); host.hidden = false }
          }`}
          />
        </>
      )),
    },
  },
})
