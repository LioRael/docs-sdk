# @docs-sdk-dev/cli

## Exports

Import from `@docs-sdk-dev/cli`. Inspect the installed entry’s TypeScript declarations for full signatures.

### Command

The `docs` commands, each a short spelling of one operation request. The CLI parses them with `parseCommand`; its
usage line and the site's CLI reference are generated from this table, so neither can name a command that does
not exist. Every operation can also be run as `docs op <id> '<input-json>'`.

### DevMessage

### DevServer

`docs dev`: build, serve the site, rebuild when a project file changes, and update open pages. Each rebuild is the
same build `docs build` runs, so what you see is what you publish; content edits reuse the cached Web build, so
they only recompile and rewrite. After a build, an open page whose HTML did not change stays as it is; one that
did is replaced in place by the Site's soft navigation, keeping scroll, focus and open disclosures, and reloads
when it cannot be. A failed rebuild keeps the last good site up and shows the error on every open page, with its
file and line, until a rebuild succeeds.

### Host

### ProjectFactory

### PublicationSource

A published site that read operations consult instead of the project's `dist/site`, such as a deployed static site.
Every read it returns is verified against the artifact inventory of the publication it opened.

### RemoteMcpOptions

### RemoteSite

### RemoteSiteOptions

A deployed static Docs SDK site read over HTTP(S). The site's `artifacts.json` names every published file with its
size and SHA-256, and the SHA-256 of `artifacts.json` itself identifies the active publication. Reads fetch only
the files a call needs and verify them against that inventory; verified bytes are cached by digest.

### SourceHostOptions

### agentGuide

The agent guide for this installed version, generated from the operation registry so it cannot describe tools
that do not exist. `packages/cli/llms.txt` is a copy that a test keeps identical.

### audit

Append one line per state-changing operation. The log records what was requested and how it ended, not inputs.

### buildProjectSite

### cliReference

Generate a command catalog from the installed CLI's command and operation registries.

### commands

### createMcpServer

### createRemoteMcpServer

A read-only MCP server over a deployed static site. It needs no project, build or project code: tools and resources
read the site's published manifest, search index, Markdown and semantic shards over HTTP(S), and every file is
verified against the site's artifact inventory. With `pin`, any other active publication is refused.

### execute

### openRemoteSite

### operations

### parseCommand

### protocolVersions

Newest first. A client requesting one of these gets it back; any other request gets the newest.

### registerCollection

Opt into dev reuse when the collection depends only on project code, the listed source reads and this revision.

### remoteSiteUrl

Normalize a site URL to the directory its files are served from.

### serveDev

### serveMcp

Serve on stdio until the client closes stdin. Only protocol messages go to stdout.

### serveRemoteMcp

Serve a deployed static site as a read-only MCP server on stdio. The site is opened first, so an unreachable site,
a URL without a publication or a pin mismatch fails before the client connects. Logs go to stderr.

### toolName

### utilityCommands

Commands that are not operations: they describe or serve the operations.
