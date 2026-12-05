# Publish the Site configuration API

The capture script resolves `@docs-sdk-dev/site/config` using the consumer's TypeScript options. It extracts the public declarations with `extractSdkExports` and gives them stable source paths and SHA-256 digests. The example retains both signatures of `defineConfig`, the Site-specific `DocsConfig` layer over Node project configuration and the declaration of `ThemePreset`.

Run this from the repository root to refresh the capture and build the reference.

```sh
bun run build:packages
node --import tsx examples/sdk-reference/src/capture.ts > examples/sdk-reference/content/sources/site-config.json
bun run docs build --root examples/sdk-reference
bun run docs trace 'section:sdk/site-config#define-config' --root examples/sdk-reference
```

The Site build reads the captured entities from its project snapshot. Use a separate capture for a different package version or set of exports. The trace includes the capture, public re-export and original declarations recorded by TypeScript. TypeScript resolves signatures and uses declaration emit for implementation files; the extraction runs through a host-owned Program.

For a programmatic consumer, [publish and read a component library](publish-and-read.md) with Core, CLI, and Reader.
