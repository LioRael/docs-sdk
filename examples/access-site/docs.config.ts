import { defineConfig } from "@docs-sdk-dev/site/config"
import { access } from "./docs.access.js"

export default defineConfig(({ environment }) => ({
  access,
  site: {
    title: "Field Station Handbook",
    ...(environment.DOCS_DEMO_PRIVATE === "1" && { access: access.rule("member") }),
    auth: { login: "/session", logout: "/session/logout" },
  },
  assetAccess: { "/protected-assets/calibration.txt": access.rule("pro") },
}))
