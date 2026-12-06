import { defineAccess } from "@docs-sdk-dev/core/access"

export const access = defineAccess({
  context: (request) =>
    request.headers.get("cookie")?.split(/;\s*/).includes("field-session=member"),
  policies: {
    member: (allowed) => allowed === true,
  },
})
