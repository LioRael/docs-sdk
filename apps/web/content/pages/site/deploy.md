---
dimensions: { locale: en }
description: "Publish the active revision, including Markdown, redirect pages, assets and the search index."
---

# Deploy a site

Set `site.url` to the public address before building. Include the path prefix when hosting under a project URL, such as `https://example.org/handbook/`. The compiler uses it for canonical links, language alternates and the sitemap.

## Publish static files

From the documentation project, run:

```sh
docs validate
docs check
docs build
docs verify
docs preview
```

Open a deep page from the preview and reload it. Follow a heading link, search for a task, and open `llms.txt`. If a route moved, test its old URL as well.

### Upload the publication

Stage the active publication for the deployment platform. The command returns the upload paths, build revision and SHA-256 of the publication inventory.

```sh
docs deploy static
docs deploy verify static
```

Upload the files from `publicDirectory` at the configured URL prefix. If your host needs the prefix in the directory tree, upload `public/` inside the returned `directory`. Configure directory indexes and a 404 response for missing routes. Deploy every file together so that search, HTML and Markdown use one revision.

Pass `--revision <build-sha256>` to stage or verify a specific build. Use `docs history` to find a prior revision and restore its complete deployment through the host's rollback.

## Prepare Vercel or Cloudflare output [#prepare-vercel-or-cloudflare]

```sh
docs deploy vercel
docs deploy cloudflare
```

The Vercel bundle includes `.vercel/output` in the returned `directory`. Use it as the deployment working directory with `vercel deploy --prebuilt`. The Cloudflare bundle contains `wrangler.jsonc` next to the assets. Use that directory with `wrangler deploy --name <your-worker>`. Run `docs deploy verify` with the same target and flags before uploading either bundle.

Add `--hybrid` to support both HTML and Markdown at public page URLs. The adapter serves prebuilt HTML and reads the matching Markdown when the request prefers it. Markdown carries `Content-Location` and bypasses shared caches. Page responses vary on `Accept` and keep the canonical URL of the HTML page. On Vercel, ordinary HTML requests go directly to static output. On Cloudflare, the Worker delegates asset delivery to the platform's asset binding.

```sh
docs deploy cloudflare --hybrid
docs deploy verify cloudflare --hybrid
```

These targets stage only the verified public publication. Use the Node deployment for protected pages, private assets and server-side authorization.

## Publish an agent interface [#publish-an-agent-interface]

Set `site.agent: true` in `docs.config.ts` and build the Site. The publication includes a discovery document at `agent.json`, an OpenAPI description and focused `llms.txt` indexes derived from the site's sections. The main `llms.txt` links to these indexes. Add your own `public/agent-instructions.md` or `public/api-versioning.md` to explain project-specific guidance. Publish an optional Skill as `public/.well-known/agent-skills/<name>/SKILL.md` with a front matter description. The generated index identifies its URL and SHA-256 digest. Set `description` or `cli` in `public/agent-profile.json` to include product information in the discovery document.

Use `docs deploy vercel --hybrid`, `docs deploy cloudflare --hybrid`, or the Node Site server to enable HTTP behavior. The homepage and public pages negotiate Markdown, `/index.md` and `/guide/topic.md` return the corresponding Markdown, and missing Markdown pages return a 404 with a link to the main index. On the homepage, `?mode=agent` returns the discovery document. Prefix these paths with the configured Site base path when mounted below the origin root.

The option reserves `/api` and `/api/v1/`. `GET /api/v1/docs` lists public document routes with optional `locale` filtering. `GET /api/v1/docs/page?path=/guide/topic/` returns one published Markdown page. Both responses identify the active build revision. The API answers failures with `application/problem+json` and serves the public projection of the publication. The default HTML experience and existing access policy continue to apply to browser requests.

## Serve the site at request time

Use the Site server when Docs SDK owns the route and you deploy a Node process. Check that the project’s `docs --help` lists the `--ssr` build option and the `start` command.

From the documentation project containing the installed CLI and your pages, build the server publication and start it:

```sh
docs build --ssr
docs start --host 127.0.0.1 --port 4173
```

In another terminal, request a real route, such as `curl -fsS http://127.0.0.1:4173/guide/recovery/` for a project with a recovery guide. Its heading and body should be present in the HTML response. Open the route in a browser to verify links, assets and search.

The server also answers agents that ask for Markdown. A request whose `Accept` header names `text/markdown` at least as highly as HTML receives the page's published Markdown at the same route, with `Content-Location` naming the Markdown file. Browsers keep receiving HTML, and every page response varies on `Accept` so caches keep the two apart. Try `curl -fsS -H "Accept: text/markdown" http://127.0.0.1:4173/guide/recovery/`. `docs dev` answers the same way. Static hosts cannot choose by header; agents there read `/content/<route>index.md` or `llms.txt`. Pages behind [Access control](/site/access/) keep their current responses.

For a container, run `docs build --ssr` and `docs deploy node` during image creation. Include the returned `directory` together with the matching CLI, Site package and project runtime dependencies. Start with `docs start --root <directory> --host 0.0.0.0` on Node.js 22.12 or newer. Set the port through `PORT` or `--port`. Keep the server directory private. If you serve public HTML through a CDN separately, route requests for protected content to the Site server.

A Node-based host that owns the HTTP listener can use `openSiteFetchHandler(root)` from `@docs-sdk-dev/site/server`. Open the handler once per deployed revision and pass it the host's Web `Request`. Return the `Response` with its status, headers and stream intact. The handler reads the public inventory and its matching private SSR bundle under the deployed root.

To render documentation inside an existing application, use its [Framework SSR route](/framework/rendering/#render-a-guide-on-the-server). The application can reuse the same access definition and session store.

## Verify page load performance [#verify-page-load-performance]

Test the deployed revision and the matching local production build with the same browser and throttling settings. Repeat cold and warm navigations and compare the median and range. In the Network panel, compare blocking stylesheets, fonts, entry modules and the largest resource dependency chain. Check a plain Markdown route and a route that uses a native view or island.

The Site keeps the article and basic links readable with JavaScript disabled. Page styles follow the compiled document and its native view. Open the development Inspector for the public route to see why the page includes each stylesheet, which client entry it uses and how many bytes the publication records for those resources. The Inspector also lists the static dependencies of each island. When investigating search, measure from the first enabled control and check that the first keystrokes are preserved under network throttling. Check a protected route separately with and without a session. Verify that private markup and asset responses remain private and bypass shared caches.

Docs Site builds browser modules for features used anywhere in the compiled publication, including non-default editions. A plain Markdown page in a mixed-framework site loads the reading shell. It loads an island's framework when the page and its loading policy require it. Search accepts input while the search dialog downloads, then fetches the dictionary and matching index data on demand.

Keep the Network panel open after it goes idle, then follow an internal link and open any island on the destination page. Check the requests in each step, including module dependencies imported by the entry. Deployment inventories can contain adapters for other pages even when the current page never requests them.
