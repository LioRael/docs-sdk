# Publish Lenso Code module references

Build this example from the Docs SDK checkout, then inspect a module and a release.

```sh
bun run docs build --root examples/code-modules
bun run docs entity 'code-module:lenso/auth' --root examples/code-modules
bun run docs entity 'code-release:lenso/auth#0.4.1' --root examples/code-modules
bun run docs trace 'section:code-modules/auth#releases' --root examples/code-modules
```

The pages under `examples/code-modules/dist/site/code-modules/` describe Auth and Files, including release refs, target languages and runtimes, composition catalogs and required project conventions. Auth lists both the default Node target and the Node targets for different HTTP host conventions. Markdown copies live under the publication's `content/` directory.

The example uses the [official Lenso module directory](https://github.com/LioRael/lenso-modules/blob/c94962429a726f2cde2237911e05ff436c4e8a12/lenso.modules.toml) verbatim. To use your own directory, change `source` in `docs.config.ts` to the project-relative path of a schema-version-1 `lenso.modules.toml`. The Provider records the captured digest and source key for every module and release. The collection consumes those same entities.

The command examples follow the [Code 0.3.8 extension's module workflow](https://github.com/LioRael/lenso-cli/blob/code-v0.3.8/docs/code-module-directory.md). Run them in a consuming project configured with the Code extension and the intended registry. Code owns target selection, registry access and preview/apply. Docs SDK reads only the captured directory when building the reference.
