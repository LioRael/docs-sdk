---
description: "Publish the active revision, including Markdown, redirect pages, assets and the search index."
---

# Deploy a static site

Set `site.url` to the public address before building. Include the path prefix when hosting under a project URL, such as `https://example.org/handbook/`. The compiler uses it for canonical links, language alternates and the sitemap.

```sh
docs validate
docs check
docs build
docs verify
docs preview
```

Open a deep page from the preview and reload it. Follow a heading link, search for a task, and open `llms.txt`. If a route moved, test its old URL as well.

## Upload the publication

Publish the **contents** of `dist/site`. This path points to the active revision under `dist/revisions`. An uploader that archives symlinks may send an empty site or a link whose target exists only on the build machine. In a clean CI workspace, copy the publication to a fresh upload directory and configure the static host to serve that directory.

```sh
cp -RL dist/site dist/deploy
```

Configure the host to serve directory indexes and `404.html`. A client-side fallback to the homepage can hide missing routes. Deploy all files from a single build together so the manifest, search shards and Markdown agree. Use the host's deployment rollback to restore a complete earlier revision.
