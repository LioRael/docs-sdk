import { build } from "esbuild"
import { fileURLToPath } from "node:url"

const styles = fileURLToPath(new URL("../../web/styles/", import.meta.url))
const outfile = fileURLToPath(new URL("../dist/site-base.css", import.meta.url))

// Next's webpack CSS loader can interpret @import layer(...) as a media query.
// Resolve the imports before handing the stylesheet to Next so the component
// layer is preserved in both webpack and Turbopack. Islands remains unlayered,
// just as in the standalone Site and React hosts.
await build({
  absWorkingDir: styles,
  stdin: {
    contents: [
      '@import "./ui-sdk-layout.css" layer(docs.components);',
      '@import "./site.css" layer(docs.components);',
      '@import "./default-theme.css" layer(docs.components);',
    ].join("\n"),
    resolveDir: styles,
    loader: "css",
  },
  outfile,
  bundle: true,
  target: "esnext",
})
