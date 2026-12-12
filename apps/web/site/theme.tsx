import { twoslashTheme } from "@docs-sdk-dev/solid/twoslash"
import "@docs-sdk-dev/solid/twoslash.css"
import "./reader-appearance/layout.css"
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({ extends: twoslashTheme() })
