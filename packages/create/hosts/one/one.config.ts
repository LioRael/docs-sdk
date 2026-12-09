import type { OneProjectOptions } from "one"
import { oneRedirects } from "@docs-sdk-dev/one/build"

export default {
  web: { defaultRenderMode: "ssg", redirects: oneRedirects() },
  native: false,
} satisfies OneProjectOptions
