# Publish a design token reference

From the Docs SDK checkout, build the example and read the published facts.

```sh
bun run docs build --root examples/tokens
bun run docs entity token:tokens/border.note --root examples/tokens
bun run docs trace 'section:tokens/reference#values' --root examples/tokens
```

Open `examples/tokens/dist/site/tokens/reference/index.html` or read `examples/tokens/dist/site/content/tokens/reference/index.md`. The page groups the tokens, shows the values and preserves the original alias expressions. The project uses the [Lenso Docs design token file](https://github.com/LioRael/lenso-docs/blob/1d420089b0fcaa7166eb7f2d861f651c6800ae4b/examples/tokens/site.tokens.json) verbatim.

The `designSystemDocs()` collection discovers captured `*.tokens.json` and `tokens.json` files. Add another set of groups to `content/sources/layout.tokens.json` and reference `{color.link}` from a shadow. Use `include` and `exclude` arrays to choose files. The JSON download retains authored and resolved values and the source of each token. The CSS download contains only properties the adapter can serialize.

To publish light and dark editions, move the original file to `content/sources/@scheme=light/site.tokens.json` and add its counterpart under `content/sources/@scheme=dark/`. Keep shared tokens outside these directories. Add `dimensions: { scheme: { kind: "edition", values: ["light", "dark"], default: "light" } }` to the project configuration and compare the samples at `/tokens/scheme/light/reference/` and `/tokens/scheme/dark/reference/`.

The recipe reads local JSON using a subset of the [Design Tokens Format](https://www.designtokens.org/tr/2025.10/format/). It handles nested groups, inherited types, `$root` and whole-token aliases, including aliases embedded in composite values. Group extensions and JSON Pointer references produce source diagnostics. The recipe checks whole-token alias types. Keep the design system’s own validation and production style transforms in its token pipeline.

The Provider records the source revision and creates a dependency from each alias to the token it reads. The collection uses those facts for its page. Changing the base color in the example changes the link and border facts as well as the projected page. Run `bun run docs impact --root examples/tokens` after editing the source to see these changes before rebuilding.
