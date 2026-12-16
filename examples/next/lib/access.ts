import { readFile } from "node:fs/promises"
import { defineAccess } from "@docs-sdk-dev/core/access"

type Session = { organization: "north" | "south"; tier: "member" | "pro"; staff?: boolean }

/** This fixture's host session store lives outside the deployment and is read for each incoming request. */
export const access = defineAccess({
  async context(request) {
    const token = /(?:^|;\s*)docs-session=([a-zA-Z0-9_-]+)(?:;|$)/.exec(
      request.headers.get("cookie") ?? "",
    )?.[1]
    const store = process.env.DOCS_FIXTURE_SESSIONS_FILE
    if (!token || !store) return { session: undefined }
    const sessions = JSON.parse(await readFile(store, "utf8")) as Record<string, Session>
    return { session: Object.hasOwn(sessions, token) ? sessions[token] : undefined }
  },
  policies: {
    member: ({ session }) => Boolean(session),
    pro: ({ session }) => session?.tier === "pro",
    internal: ({ session }) => session?.staff === true,
    organization: ({ session }, resource) =>
      "identity" in resource && resource.identity.scope === "private/" + session?.organization,
  },
})
