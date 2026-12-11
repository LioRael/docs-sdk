import assert from "node:assert/strict"
import test from "node:test"
import { renderToStaticMarkup } from "react-dom/server"
import { renderArtifact } from "@docs-sdk-dev/react/content"

test("React tables omit structural whitespace while preserving authored text and code", () => {
  const html = renderToStaticMarkup(
    renderArtifact(
      {
        html: `<table>
<caption>Option table</caption>
<colgroup> <col> <col> </colgroup>
<thead> <tr> <th>Option</th> <th>Value</th> </tr> </thead>
<tbody> <tr> <td>one <em>two</em> three</td> <td>four</td> </tr> </tbody>
<tfoot> <tr> <td colspan="2">End</td> </tr> </tfoot>
</table>
<pre data-docs-bound-code=""><code>const n = 1
  const m = 2
</code></pre>`,
      },
      {
        document: {
          identity: { scope: "guide", id: "table", dimensions: {} },
          title: "Table",
          route: "/guide/table/",
        },
        section: { id: "body" },
        source: undefined,
        locale: "en",
        surface: "page",
      },
    ),
  )
  assert.doesNotMatch(html, /<(?:table|colgroup|thead|tbody|tfoot|tr)>[\t\n\f\r ]+/)
  assert.doesNotMatch(html, /[\t\n\f\r ]+<\/(?:table|colgroup|thead|tbody|tfoot|tr)>/)
  assert.match(html, /<caption>Option table<\/caption>/)
  assert.match(html, /<td>one <em>two<\/em> three<\/td>/)
  assert.match(html, /const n = 1\n  const m = 2\n/)
})
