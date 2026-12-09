import { expect, test, type Page } from "@playwright/test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { buildSite } from "@docs-sdk-dev/site/build"
import { serveSite } from "@docs-sdk-dev/site/server"

async function scripts(page: Page) {
  return page.evaluate(() =>
    performance
      .getEntriesByType("resource")
      .filter(
        (entry): entry is PerformanceResourceTiming =>
          entry instanceof PerformanceResourceTiming &&
          new URL(entry.name).pathname.endsWith(".js"),
      )
      .map(({ name, encodedBodySize }) => ({
        name: new URL(name).pathname.split("/").at(-1),
        bytes: encodedBodySize,
      })),
  )
}

for (const renderer of ["solid", "react"] as const) {
  test(`repeated document includes and shared context in the ${renderer} Site`, async ({
    browser,
    page,
    request,
  }, testInfo) => {
    test.setTimeout(120_000)
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/document-state-"))
    let server: Awaited<ReturnType<typeof serveSite>> | undefined
    try {
      await mkdir(resolve(root, "content/pages/guide/_shared"), { recursive: true })
      await mkdir(resolve(root, "site"))
      await writeFile(
        resolve(root, "docs.config.ts"),
        `
import { defineConfig, defineComponent } from "@docs-sdk-dev/site/config"
export default defineConfig({
  site: {
    renderer: "${renderer}",
    persistenceId: "document-state-test",
    context: {
      keys: [{ id: "deployment.replicas", default: 1, scope: "project", persistence: "session" }],
      grants: {
        Increment: { read: ["deployment.replicas"], write: ["deployment.replicas"] },
        VueStatus: { read: ["deployment.replicas"] },
        SvelteStatus: { read: ["deployment.replicas"] },
      },
    },
  },
  components: [
    ...["vue", "svelte"].map((framework) => defineComponent({
      name: framework === "vue" ? "VueStatus" : "SvelteStatus",
      framework,
      web: "site/status." + framework,
      activation: "eager",
      props: { replicas: { type: "number", required: true } },
      markdown: ({ props }) => "Replicas " + props.replicas + ".",
    })),
    defineComponent({
      name: "Increment",
      web: "site/increment.tsx",
      activation: "eager",
      props: { value: { type: "number", required: true } },
      markdown: () => "Adjust radius.",
    }),
    defineComponent({
      name: "Switch",
      web: "site/switch.tsx",
      activation: "eager",
      props: { checked: { type: "boolean", required: true } },
      markdown: () => "Advanced options control.",
    }),
    defineComponent({
      name: "Preview",
      web: "site/preview.ts",
      framework: "react",
      activation: "eager",
      props: { radius: { type: "number", required: true } },
      markdown: ({ props }) => "Preview radius " + props.radius + ".",
    }),
  ],
})
`,
      )
      await writeFile(
        resolve(root, "site/increment.tsx"),
        `
export default function Increment(props: { value: number; onValueChange(value: number): void }) {
  return <button onClick={() => props.onValueChange(props.value + 1)}>Increase radius</button>
}
`,
      )
      await writeFile(
        resolve(root, "site/switch.tsx"),
        `
export default function Switch(props: { checked: boolean; onCheckedChange(value: boolean): void }) {
  return <button onClick={() => props.onCheckedChange(!props.checked)}>Toggle advanced</button>
}
`,
      )
      await writeFile(
        resolve(root, "site/preview.ts"),
        `
import { createElement } from "react"
export default function Preview(props: { radius: number }) {
  return createElement("output", {}, "React radius " + props.radius)
}
`,
      )
      await writeFile(
        resolve(root, "site/status.vue"),
        '<script setup>defineProps(["replicas"])</script><template><output>Vue replicas {{replicas}}</output></template>',
      )
      await writeFile(
        resolve(root, "site/status.svelte"),
        "<script>let { replicas } = $props()</script><output>Svelte replicas {replicas}</output>",
      )
      await writeFile(
        resolve(root, "content/pages/guide/_shared/playground.mdx"),
        `---
props:
  name: { type: string }
state:
  radius: 8
  advanced: false
---
# Preview

## {{props.name}}

Current radius: {{state.radius}}px.

\`\`\`text docs-values
radius={{state.radius}}
\`\`\`

<Increment bind:value="state.radius" />

<Include src="./summary.mdx" with={{ radius: ref("state.radius") }} />

<Switch bind:checked="state.advanced" />

<When test={ref("state.advanced")}>

### Advanced options

Advanced content.

</When>
`,
      )
      await writeFile(
        resolve(root, "content/pages/guide/_shared/summary.mdx"),
        `---
props:
  radius: { type: number }
---
# Summary

<Include src="./output.mdx" with={{ size: ref("props.radius") }} />
`,
      )
      await writeFile(
        resolve(root, "content/pages/guide/_shared/output.mdx"),
        `---
props:
  size: { type: number }
---
# Output

Forwarded radius: {{props.size}}px.

<Preview radius={ref("props.size")} />
`,
      )
      await writeFile(
        resolve(root, "content/pages/guide/index.mdx"),
        `# Playground

<Include src="./_shared/playground.mdx" key="button" with={{ name: "Button" }} />

<Include src="./_shared/playground.mdx" key="card" with={{ name: "Card" }} />

## Deployment

<Increment bind:value="context.deployment.replicas" />

Shared replicas: {{context.deployment.replicas}}.

<VueStatus replicas={ref("context.deployment.replicas")} />

<SvelteStatus replicas={ref("context.deployment.replicas")} />

[Reading](/guide/reading/)
`,
      )
      await writeFile(
        resolve(root, "content/pages/guide/reading.md"),
        "# Reading\n\nReading replicas: {{context.deployment.replicas}}.",
      )
      await writeFile(resolve(root, "content/pages/guide/about.md"), "# About\n\nPlain prose.")
      await writeFile(
        resolve(root, "content/pages/guide/outline.mdx"),
        `---
state: { middle: false, nested: false }
outline: { depth: [2, 3] }
---
# Outline

## Before

<Switch bind:checked="state.middle" />

<When test={ref("state.middle")}>

## Middle

<Switch bind:checked="state.nested" />

<When test={ref("state.nested")}>

### Nested

</When>

</When>

## After

### Details
`,
      )
      await buildSite(root, { ssr: true })
      server = await serveSite(root, { host: "127.0.0.1", port: 0 })
      const url = new URL("guide/index/", server.url).href
      const ssr = await request.get(url)
      expect(await ssr.text()).toContain("Preview radius 8.")

      const noJs = await browser.newContext({ javaScriptEnabled: false })
      try {
        const fallback = await noJs.newPage()
        await fallback.goto(url)
        await expect(fallback.getByText("Current radius: 8px.").first()).toBeVisible()
        await expect(
          fallback.getByRole("heading", { name: "Advanced options" }).first(),
        ).toBeHidden()
      } finally {
        await noJs.close()
      }

      await page.goto(new URL("guide/about/", server.url).href)
      await expect(page.getByText("Plain prose.")).toBeVisible()
      await expect(page.locator("[data-docs-scope]")).toHaveCount(0)
      await page.waitForLoadState("networkidle")
      const staticScripts = await scripts(page)
      expect(staticScripts.some(({ name }) => name?.startsWith("document-state-"))).toBe(false)

      await page.goto(url)
      const instances = page.locator("[data-docs-state]")
      await expect(instances).toHaveCount(2)
      const button = instances.filter({ has: page.getByRole("heading", { name: "Button" }) })
      const card = instances.filter({ has: page.getByRole("heading", { name: "Card" }) })
      await expect(button.getByText("React radius 8")).toBeVisible()
      await expect(card.getByText("React radius 8")).toBeVisible()
      await button.getByRole("button", { name: "Increase radius" }).click()
      await expect(button.getByText("Current radius: 9px.")).toBeVisible()
      await expect(button.getByText("React radius 9")).toBeVisible()
      await expect(button.getByText("Forwarded radius: 9px.")).toBeVisible()
      await expect(button.locator("code").filter({ hasText: "radius=9" })).toBeVisible()
      const advanced = button.getByRole("heading", { name: "Advanced options" })
      await expect(advanced).toBeHidden()
      await button.getByRole("button", { name: "Toggle advanced" }).click()
      await expect(advanced).toBeVisible()
      await expect(advanced).toHaveAttribute("id", "button--advanced-options")
      // The compact outline omits headings below a section's shallowest level in every branch.
      const link = page.locator('[data-docs-toc] a[href="#button--advanced-options"]:visible')
      await expect(link).toHaveCount(0)
      await expect(card.getByRole("heading", { name: "Advanced options" })).toBeHidden()
      await button.getByRole("button", { name: "Toggle advanced" }).click()
      await expect(advanced).toBeHidden()
      await expect(link).toHaveCount(0)
      await expect(card.getByText("Current radius: 8px.")).toBeVisible()
      await expect(card.getByText("React radius 8")).toBeVisible()
      await page.getByRole("button", { name: "Increase radius" }).last().click()
      await expect(page.getByText("Shared replicas: 2.")).toBeVisible()
      await expect(page.getByText("Vue replicas 2")).toBeVisible()
      await expect(page.getByText("Svelte replicas 2")).toBeVisible()
      const interactiveScripts = await scripts(page)
      await testInfo.attach("javascript-resources", {
        body: JSON.stringify({ staticScripts, interactiveScripts }, null, 2),
        contentType: "application/json",
      })
      const summarize = (resources: typeof staticScripts) => ({
        requests: resources.length,
        encodedBytes: resources.reduce((total, resource) => total + resource.bytes, 0),
      })
      console.log(
        JSON.stringify({
          renderer,
          static: summarize(staticScripts),
          interactive: summarize(interactiveScripts),
        }),
      )

      await page.goto(new URL("guide/outline/", server.url).href)
      const outline = page.locator('[data-slot="docs-outline"] [data-docs-toc]')
      const entries = outline.locator("a[href^='#']:visible")
      const toggles = page.getByRole("button", { name: "Toggle advanced" })
      await expect(entries).toHaveText(["Before", "After", "Details"])
      await toggles.first().click()
      await expect(entries).toHaveText(["Before", "Middle", "After", "Details"])
      await toggles.nth(1).click()
      await expect(entries).toHaveText(["Before", "Middle", "Nested", "After", "Details"])
      const level = (anchor: string) =>
        outline.locator(`a[href="#${anchor}"]`).getAttribute("data-level")
      expect(Number(await level("nested"))).toBeGreaterThan(Number(await level("middle")))
      expect(await level("middle")).toBe(await level("after"))
      await toggles.first().click()
      await expect(entries).toHaveText(["Before", "After", "Details"])
      await toggles.first().click()
      await expect(entries).toHaveText(["Before", "Middle", "Nested", "After", "Details"])
      await expect(outline.locator("a[href^='#']")).toHaveText([
        "Before",
        "Middle",
        "Nested",
        "After",
        "Details",
      ])
      await entries.filter({ hasText: "Nested" }).click()
      await expect(page).toHaveURL(/#nested$/)
      await expect(page.getByRole("heading", { name: "Nested" })).toBeInViewport()

      await page.goto(url)
      await page.getByRole("link", { name: "Reading", exact: true }).first().click()
      await expect(page.getByText("Reading replicas: 2.")).toBeVisible()
      await page.reload()
      await expect(page.getByText("Reading replicas: 2.")).toBeVisible()
      await page.goBack()
      await expect(button.getByText("Current radius: 8px.")).toBeVisible()
    } finally {
      await server?.close()
      await rm(root, { recursive: true, force: true })
    }
  })
}
