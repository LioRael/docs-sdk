import { composeThemes } from "@docs-sdk-dev/solid/theme"
import { askAiTheme } from "@docs-sdk-dev/solid/ask-ai"
import { bannerTheme } from "@docs-sdk-dev/solid/banner"
import { imageZoomTheme } from "@docs-sdk-dev/solid/image-zoom"
import { pageActionsTheme } from "@docs-sdk-dev/solid/page-actions"
import { twoslashTheme } from "@docs-sdk-dev/solid/twoslash"
import "@docs-sdk-dev/solid/ask-ai.css"
import "@docs-sdk-dev/solid/banner.css"
import "@docs-sdk-dev/solid/image-zoom.css"
import "@docs-sdk-dev/solid/page-actions.css"
import "@docs-sdk-dev/solid/twoslash.css"

export default composeThemes(
  bannerTheme({
    id: "v2-launch",
    message: "Version 2 is out.",
    link: { href: "/guide/next/", text: "Read what changed" },
  }),
  pageActionsTheme({ url: "https://docs.example.test", targets: ["copy"] }),
  imageZoomTheme(),
  askAiTheme({ endpoint: "/api/ask" }),
  twoslashTheme(),
)
