# Publish a command-catalog reference

This example imports real `help --json` output from the [Lenso CLI command catalog](https://github.com/LioRael/lenso-cli/blob/d23c392cd08995e7f837f61438b6332b6f66edb4/docs/protocol.md#static-command-discovery-source-development). The capture includes the Lenso management commands and the embedded Acme example's `hello` alias.

```sh
bun run docs build --root examples/command-catalog
bun run docs entity command:acme/hello --root examples/command-catalog
bun run docs trace 'section:acme/hello#contract' --root examples/command-catalog
```

The Acme page shows the CLI arguments and workflow contract separately. For example, the JSON retains the explicitly empty effects array and the absent verification declaration. Every alias cites its original JSON Pointer and the captured catalog revision.

To generate a new capture, run the following with the source-development binaries from the referenced Lenso CLI checkout. Supply a directory for the project whose commands you want to document.

```sh
lenso --project "$project" help --json --offline > lenso.json
acme --project "$project" help hello --json --offline > acme.json
```

Put the exports under `content/sources/` and configure each executable, scope and source in `docs.config.ts`. The Provider imports schema version 1. Docs SDK only reads the captured files when generating the reference.
