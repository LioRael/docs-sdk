import { composeThemes } from "@docs-sdk-dev/solid/theme"
import { pageActionsTheme } from "@docs-sdk-dev/solid/page-actions"
import { twoslashTheme } from "@docs-sdk-dev/solid/twoslash"
import "@docs-sdk-dev/solid/page-actions.css"
import "@docs-sdk-dev/solid/twoslash.css"
import { zhCN } from "../localization.js"

// The official site uses the opt-in plugins it documents, so readers can try them on the pages that describe them.
export default composeThemes(
  pageActionsTheme({
    url: "https://docs-sdk.dev",
    labels: {
      "zh-CN": {
        copyPage: zhCN.copyPage,
        openInChatGpt: zhCN.openInChatGpt,
        openInClaude: zhCN.openInClaude,
      },
    },
  }),
  twoslashTheme(),
)
