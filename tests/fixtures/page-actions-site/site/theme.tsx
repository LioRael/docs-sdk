import { defineTheme } from "@docs-sdk-dev/solid/theme"
import { pageActionsTheme } from "@docs-sdk-dev/solid/page-actions"
import "@docs-sdk-dev/solid/page-actions.css"

export default defineTheme({ extends: pageActionsTheme({ url: "https://docs.example.test", targets: ["copy", "claude"] }) })
