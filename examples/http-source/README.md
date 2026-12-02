# Authenticated CMS export

Point the tracked declaration at a JSON endpoint returning an array of articles with `id`, `title`, `body` and `published`. Set `DOCS_CMS_BEARER` in the synchronization process and run `docs sources sync articles`. Commit the resulting `articles.http-lock.json`. A clean checkout runs `docs sources restore articles` to retrieve the same bytes. A changed upstream export requires a new sync and lock review.

Compilation uses the verified local snapshot mounted at `sources/articles/snapshot.json`. Only published rows become documentation. The bearer value stays in the sync process. A warm restore and build can run offline without it. The endpoint must provide a single UTF-8 JSON response of at most 16 MiB, over HTTPS or loopback HTTP. Redirects are rejected.
