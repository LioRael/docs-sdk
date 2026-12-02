# Publish help articles from SQLite

This example reads the application's `help_articles(id, title, body, published)` table through a read-only connection. One ordered query selects published rows. From a project with the example configuration, run:

```sh
mkdir -p content
node --experimental-sqlite /path/to/examples/database/export.mjs /path/to/help.sqlite > content/articles.next &&
  mv content/articles.next content/articles.json &&
  bun run docs build
```

The site's only database input is the reviewed JSON snapshot. Each public row generates a Markdown article with its row ID and source revision. The static site and Reader can run elsewhere without a database connection. A database change appears after the next explicit export.
