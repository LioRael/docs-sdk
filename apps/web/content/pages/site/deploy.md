---
description: "Publish the active revision, including Markdown, redirect pages, assets and the search index."
---

# Deploy a site

Set `site.url` to the public address before building. Include the path prefix when hosting under a project URL, such as `https://example.org/handbook/`. The compiler uses it for canonical links, language alternates and the sitemap.

## Publish static files

Choose this path for a static host, including projects created with the npm 0.3.0 starter. From the documentation project, run:

```sh
docs validate
docs check
docs build
docs verify
docs preview
```

Open a deep page from the preview and reload it. Follow a heading link, search for a task, and open `llms.txt`. If a route moved, test its old URL as well.

### Upload the publication

Publish the **contents** of `dist/site`. This path points to the active revision under `dist/revisions`. An uploader that archives symlinks may send an empty site or a link whose target exists only on the build machine. In a clean CI workspace, copy the publication to a fresh upload directory and configure the static host to serve that directory.

```sh
cp -RL dist/site dist/deploy
```

Configure the host to serve directory indexes and `404.html`. A client-side fallback to the homepage can hide missing routes. Deploy all files from a single build together so the manifest, search shards and Markdown agree. Use the host's deployment rollback to restore a complete earlier revision.

## Serve the site at request time

Use the Site server when Docs SDK owns the route and you deploy a Node process. This path requires a CLI with the SSR build and start commands. The published npm 0.3.0 CLI supports static Site builds only.

From the documentation project containing the installed CLI and your pages, build the server publication and start it:

```sh
docs build --ssr
docs start --host 127.0.0.1 --port 4173
```

In another terminal, request a real route, such as `curl -fsS http://127.0.0.1:4173/guide/recovery/` for a project with a recovery guide. Its heading and body should be present in the HTML response. Open the route in a browser to verify links, assets and search.

For a container, run `docs build --ssr` during the build and `docs start --host 0.0.0.0` from the documentation project as the start command. Supply the port through the host's `PORT` environment variable or pass `--port` explicitly. Run on Node.js 22.12 or later. You can start directly in the build workspace. To deploy elsewhere, include the following from the same build:

- The contents of `dist/site/` at that path, following its symlink when copying.
- The `serverDirectory` printed by the SSR build, at `dist/server/<buildRevision>/`.
- The matching Site CLI and its installed runtime dependencies.

Start from the project directory containing `dist/`. The static publication produced by the SSR build can also be uploaded to a static host.

If an existing application must authenticate a request or wrap the article in its own layout, use its [Framework SSR route](/framework/rendering/#render-a-guide-on-the-server).
