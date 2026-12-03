import { randomUUID } from "node:crypto"
import { defineAccess } from "@docs-sdk-dev/core/access"

type Account = { name: string; tier: "member" | "pro" | "internal"; tenant: "fern" | "orchid" }
const accounts = {
  member: { name: "Member", tier: "member", tenant: "fern" },
  pro: { name: "Pro member", tier: "pro", tenant: "fern" },
  internal: { name: "Staff", tier: "internal", tenant: "fern" },
  orchid: { name: "Orchid member", tier: "member", tenant: "orchid" },
} satisfies Record<string, Account>
const sessions = new Map<string, Account>()
const cookie = "docs_demo"
const sessionID = (request: Request) =>
  request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(cookie + "="))
    ?.slice(cookie.length + 1)

export const access = defineAccess({
  context(request) {
    const id = sessionID(request)
    return { account: id ? sessions.get(id) : undefined }
  },
  policies: {
    member: ({ account }) => account !== undefined,
    pro: ({ account }) => account?.tier === "pro" || account?.tier === "internal",
    internal: async ({ account }) => account?.tier === "internal",
    tenant: ({ account }, resource) =>
      "route" in resource && resource.route === "/guide/" + account?.tenant + "/",
  },
  account: ({ account }) => account && { name: account.name },
  async handle(request) {
    const logout = new URL(request.url).pathname.endsWith("/session/logout")
    if (request.method === "GET")
      return new Response("Use the local demo session command in the example README.\n")
    if ((logout && request.method === "POST") || request.method === "DELETE") {
      const id = sessionID(request)
      if (id) sessions.delete(id)
      const header = { "set-cookie": cookie + "=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" }
      return logout
        ? new Response(null, { status: 303, headers: { ...header, location: "/" } })
        : new Response(null, { status: 204, headers: header })
    }
    if (request.method !== "POST") return new Response(null, { status: 405 })
    const key = process.env.DOCS_DEMO_PASSWORD
    if (!key || request.headers.get("authorization") !== "Bearer " + key)
      return new Response(null, { status: 401 })
    const body: unknown = await request.json().catch(() => undefined)
    if (
      !body ||
      typeof body !== "object" ||
      !("account" in body) ||
      typeof body.account !== "string" ||
      !Object.hasOwn(accounts, body.account)
    )
      return new Response(null, { status: 400 })
    const id = randomUUID()
    sessions.set(id, accounts[body.account as keyof typeof accounts])
    return new Response(null, {
      status: 204,
      headers: { "set-cookie": cookie + "=" + id + "; Path=/; HttpOnly; SameSite=Lax" },
    })
  },
})
