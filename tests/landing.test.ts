import assert from "node:assert/strict"
import test from "node:test"
import { renderLandingHero } from "../packages/site/src/landing.ts"

test("the static landing hero renders only the configured panels", () => {
  const base = { title: "Docs & guides", actions: [{ label: "Start", href: "./guide/" }] }
  const minimal = renderLandingHero(base)
  assert.match(minimal, /data-landing-previews="none"/)
  assert.match(minimal, /<h1>Docs &amp; guides<\/h1>/)
  assert.match(minimal, /href="\.\/guide\/"[^>]*>Start<\/a>/)
  assert.doesNotMatch(minimal, /landing-stage|<script/)
  const mobile = renderLandingHero({
    ...base,
    previews: { mobile: { src: "/mobile.png", alt: "Phone preview" } },
  })
  assert.match(mobile, /data-landing-previews="mobile"/)
  assert.match(mobile, /aria-label="Phone preview"/)
  assert.doesNotMatch(mobile, /landing-stage-desktop/)
})

test("landing options escape authored values and reject active URL schemes", () => {
  const markup = renderLandingHero({
    title: '<script>"test"</script>',
    description: ["First < Second", "Quoted & text"],
    logo: { src: '/a"onload=".svg' },
    previews: { desktop: { src: '/preview");x:.png', alt: '"quoted"' } },
  })
  assert.match(markup, /First &lt; Second<br>Quoted &amp; text/)
  assert.match(markup, /%22\);x:\.png/)
  assert.doesNotMatch(markup, /<script>|src="[^"]*"onload=/)
  for (const href of ["javascript:alert(1)", "data:text/html,boom", "java\tscript:alert(1)"]) {
    assert.throws(() => renderLandingHero({ title: "Docs", actions: [{ label: "Open", href }] }))
  }
})
