import test from "node:test"
import assert from "node:assert/strict"
import { mountHtml, mountMarkdown } from "../packages/node/src/site-mount.ts"

test("mounted artifacts preserve external URLs, fragments, code and opaque resource data", () => {
  const html = mountHtml(
    '<img src="/icon" srcset="data:image/png;base64,abc 1x, /icon-2 2x"><template><a href="/guide/">Guide</a></template><a href="//other.test">Other</a><a href="#a">Here</a><pre>href="/guide/"</pre>',
    "/manual",
  )
  assert.match(html, /src="\/manual\/icon"/)
  assert.ok(html.includes('srcset="data:image/png;base64,abc 1x, /manual/icon-2 2x"'))
  assert.ok(html.includes('<template><a href="/manual/guide/">'))
  assert.ok(html.includes('href="//other.test"'))
  assert.ok(html.includes('href="#a"'))
  assert.ok(html.includes('<pre>href="/guide/"</pre>'))
  const markdown =
    "[Read](/guide/) and ![Logo][icon].\n\n[icon]: /icon\n\n`[Code](/guide/)` [Other](//other.test)"
  assert.equal(
    mountMarkdown(markdown, "/manual"),
    markdown.replace("](/guide/)", "](/manual/guide/)").replace("]: /icon", "]: /manual/icon"),
  )
})
