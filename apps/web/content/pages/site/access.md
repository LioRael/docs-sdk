---
dimensions: { locale: en }
description: "Require login for private docs using your existing sessions, policies and tenant permissions."
---

# Access control

If your docs need login, use a server that checks the session on each request. Keep private content out of static files, public search and shared caches. Add one server-side access definition to `docs.config.ts` and use its policy names in content. Your application supplies the session and permission data. A public Markdown site needs no access configuration.

## Connect a session

Define the policies in a server-only module. The host must resolve the request to an authenticated session and read its current permissions. The declarations below show the host functions this configuration expects. Import your own implementations in their place. You can move the access definition to a separate `docs.access.ts` file and reuse it in an embedded route.

```ts
// docs.config.ts
import { defineAccess } from "@docs-sdk-dev/core/access"
import { defineConfig } from "@docs-sdk-dev/site/config"

type HostSession = {
  displayName: string
  permissions: readonly string[]
  organizations: readonly string[]
}

declare function getSession(request: Request): Promise<HostSession | null>
declare function handleAuthRequest(request: Request): Promise<Response | undefined>

export const access = defineAccess({
  async context(request) {
    return { session: await getSession(request) }
  },
  policies: {
    member: ({ session }) => session != null,
    pro: ({ session }) => session?.permissions.includes("docs:pro") === true,
    internal: ({ session }) => session?.permissions.includes("docs:internal") === true,
    tenant: ({ session }, resource) =>
      "identity" in resource && session?.organizations.includes(resource.identity.scope) === true,
  },
  account: ({ session }) => (session ? { name: session.displayName } : undefined),
  handle: handleAuthRequest,
})

export default defineConfig({
  access,
  site: {
    auth: { login: "/login", logout: "/logout", routes: ["/auth/callback"] },
    // For a whole-site gate, add access: access.rule("member").
  },
  assetAccess: {
    "/protected-assets/deployment-guide.pdf": access.rule("pro"),
  },
})
```

The resolver receives a Web `Request`. A policy may await a permission lookup or inspect the compiled resource identity. Use the host session for identity, roles, subscriptions and tenant membership. URL parameters, reading preferences and Docs SDK Dimensions can select an edition and do not establish membership.

Use root-relative, query-free paths for auth endpoints. Site dispatches those paths to `handle` before the documentation gate. A custom host can point to its own handler instead. Configure the identity provider’s allowed callbacks in that host. When implementing a handler, validate any requested return destination as local and apply the host’s cookie and CSRF rules. The Site theme submits the logout action with POST.

Provide `account` if the theme should distinguish a signed-in reader who lacks access from a reader who needs to sign in. Return display fields the reader may see.

## Assign policies to content

Use the same access rule in Markdown, MDX, JSON or TypeScript. A document rule applies across its editions. Use `editionAccess` to limit one edition independently.

```yaml
---
title: Deployment guide
access:
  all: [member]
  any: [pro, internal]
---
```

Inside a rule, `all` requires every named policy and `any` requires at least one. When both are present, both groups must pass. The Site, Publication, Collection, Document and Edition requirements accumulate. A child cannot remove an inherited requirement. When writing TypeScript, `access.rule(...)` completes and checks policy names from the definition.

Set `access` on a Collection to protect its entries. Set `sectionAccess` by semantic section ID on a document or attach `access` directly to a template section. Ordinary Markdown and MDX have a `body` section. To protect a smaller block, use a top-level restricted directive:

```md
# Deployment

Every reader sees this introduction.

:::restricted{access="pro"}

## Recovery keys

Paid members can read these instructions.
:::
```

A block can also sit inside a `When` branch in MDX. For example, a field-inspection branch can contain a `:::restricted{access="member"}` block for calibration. The selected branch and session determine what readers see in the page, outline, Markdown and Agent output. A policy for a conditional section or block can read the resolved selection from `resource.context`. Keep checking the host session for permission.

Structured JSON and TypeScript content can place `access` on a top-level block. Access to a protected transclusion requires access to the referenced content, including protected blocks it copies. A projection that contains a link or embeds a restricted dependency can be withheld as a unit. Keep an independently accessible introduction in its own block or section.

Keep protected local files under `protected-assets/` and register their deployed root-relative URLs in `assetAccess`. A linked asset can also inherit restrictions from its reader. Project `public/` follows the host’s own deployment rules. Next.js serves that directory directly, so the Docs SDK Web builder refuses restricted files there.

## Build and deploy

```sh
docs build --ssr
docs start
```

Publish the contents of `dist/site` to the public origin. Keep the matching `dist/server/<buildRevision>/` beside it in server-only storage. Send protected paths and protected API requests to the Site server. Send mixed pages to the Site server when their full content depends on authorization. Their public projection can still be served on a static host. A pure-static build of a restricted project fails with `DOCS_ACCESS_DELIVERY`.

Site derives public navigation, outlines, Markdown, search and semantic artifacts from the public view. Request-time HTML and content endpoints read a view constructed with the current session. Protected responses use `Cache-Control: private, no-store` and vary by Cookie and Authorization. Preserve those headers in the proxy, bypass shared caching for protected routes, and keep strict deployment rules around the server directory.

The protected HTTP endpoints live under `/api/docs/`. Use `manifest`, `search?q=…`, `semantic?id=…`, `markdown?route=…`, `agent?route=…`, `llms.txt`, `llms-full.txt` and POST `mcp` with the caller’s usual cookie or bearer token. The HTTP MCP endpoint exposes documentation Context, Check and visible resources. Check evaluates the caller’s published view. Local CLI checks analyze the working project and run with the developer’s filesystem access. `docs dev` uses request authorization for a protected project and disables its browser authoring and inspection routes.

Read [Framework hosts](/framework/hosts/) to reuse the same definition in an application, or [Deploy a site](/site/deploy/) for the server layout.
