import "server-only"

import { content } from "@docs-sdk-dev/core/content"

export const meta = { title: "Internal release", access: "member" }
export const body = content.group([
  content.paragraph("Confidential release marker for the authorized fixture."),
])
export { default } from "../../../../lib/private-view"
