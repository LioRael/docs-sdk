# Publish a design token reference

From the Docs SDK checkout, build the example and read the published facts.

```sh
bun run docs build --root examples/tokens
bun run docs entity token:tokens/border.note --root examples/tokens
bun run docs trace 'section:tokens/reference#values' --root examples/tokens
```

Open `examples/tokens/dist/site/tokens/reference/index.html` or read `examples/tokens/dist/site/content/tokens/reference/index.md`. The page groups the tokens, shows the values and preserves the original alias expressions. The project uses the [Lenso Docs design token file](https://github.com/LioRael/lenso-docs/blob/1d420089b0fcaa7166eb7f2d861f651c6800ae4b/examples/tokens/site.tokens.json) verbatim.

To import another file, update `source`, `scope` and `title` in `docs.config.ts`. The recipe reads local JSON using a subset of the [Design Tokens Format](https://www.designtokens.org/tr/2025.10/format/). It handles nested groups, inherited types, `$root` and whole-token aliases, including aliases embedded in composite values. Group extensions and JSON Pointer references produce source diagnostics. The recipe checks whole-token alias types. Enforcing each token type's schema and transforming values into application styles are the responsibility of the host's token pipeline.

The Provider records the source revision and creates a dependency from each alias to the token it reads. The collection uses those facts for its page. Changing the base color in the example changes the link and border facts as well as the projected page. Run `bun run docs impact --root examples/tokens` after editing the source to see these changes before rebuilding.
