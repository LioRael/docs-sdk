import { bannerTheme } from "@docs-sdk-dev/solid/banner"
import "@docs-sdk-dev/solid/banner.css"

export default bannerTheme({
  id: "v2-launch",
  message: "Version 2 is out.",
  link: { href: "/guide/next/", text: "Read what changed" },
})
