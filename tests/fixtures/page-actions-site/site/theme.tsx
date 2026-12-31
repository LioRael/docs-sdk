import { pageActionsTheme } from "@docs-sdk-dev/solid/page-actions"
import "@docs-sdk-dev/solid/page-actions.css"

export default pageActionsTheme({
  targets: ["copy","share","chatgpt","claude"],
  placement: "outline",
  url: "https://docs.example.test",
  labels: { en: { copyPage: "Copy Markdown" } },
})
