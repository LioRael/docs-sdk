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

test("Islands layouts preserve all actions and safely customize artwork, labels and height", () => {
  const actions = ["Start", "Learn", "Edit", "More"].map((label) => ({
    label,
    href: "./guide/",
    description: "One < two",
  }))
  for (const layout of ["mark", "poster", "index"] as const) {
    const hero = renderLandingHero({
      layout,
      title: "Docs",
      headline: ["Ship", "<today>"],
      height: "80svh",
      actions,
      visual: "none",
      logo: false,
    })
    assert.equal(hero.match(/<a /g)?.length, 4)
    assert.match(hero, /--docs-landing-height:80svh/)
    assert.doesNotMatch(hero, /landing-art|<script|landing-emblem/)
    if (layout === "poster") assert.match(hero, /<em>&lt;today&gt;<\/em>/)
    if (layout === "index") assert.match(hero, /<small>One &lt; two<\/small>/)
    assert.throws(() =>
      renderLandingHero({
        layout,
        title: "Docs",
        actions: [{ label: "Bad", href: "javascript:alert(1)" }],
      }),
    )
  }
  const image = renderLandingHero({
    title: "Site",
    layout: "index",
    visual: { src: "/site.webp", alt: "Cover" },
    logo: { src: "/icon.svg" },
  })
  assert.match(image, /alt="Cover"/)
  assert.doesNotMatch(image, /canvas|<script|<nav/)
  const silk = renderLandingHero({
    title: "Docs",
    layout: "mark",
    silk: { speed: 0.35, interactive: false, playLabel: 'Play "Silk"' },
  })
  assert.match(silk, /data-speed="0.35" data-interactive="false"/)
  assert.match(silk, /data-play="Play &quot;Silk&quot;"/)
  assert.throws(() => renderLandingHero({ layout: "poster", title: "Site", height: -30 }))
  assert.throws(() =>
    renderLandingHero({ layout: "mark", title: "Site", silk: { speed: Infinity } }),
  )
})
