# create-docs-sdk

Create a Docs SDK documentation site:

```sh
bunx create-docs-sdk my-docs
# or: npm create docs-sdk my-docs
```

Then `cd my-docs`, install with your package manager, and run the project's `dev` script (`npm run dev`, `pnpm dev`, or `bun run dev`). The project's `AGENTS.md` points agents at the documentation and skill of the installed version.

Add `--components` to start a component library manual. Open `/components/` after starting the site. Edit `src/badge.tsx` and its sibling example, then export your own components from `src/index.ts`. The integration generates the catalog and references from those exports.
