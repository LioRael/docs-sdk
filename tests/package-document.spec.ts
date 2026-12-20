import { expect, test } from "@playwright/test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { publishDocumentation } from "@docs-sdk-dev/cli/dependency"
import { buildSite } from "@docs-sdk-dev/site/build"
import { serveSite } from "@docs-sdk-dev/site/server"

test("pinned public package components accept props and mount consumer-authorized islands", async ({
  page,
}) => {
  test.setTimeout(90_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/package-doc-component-"))
  let server: Awaited<ReturnType<typeof serveSite>> | undefined
  try {
    const producer = join(root, "producer")
    const consumer = join(root, "consumer")
    const installed = join(consumer, "node_modules", "component-notes")
    for (const project of [producer, consumer])
      await mkdir(join(project, "content/pages/guide"), { recursive: true })
    await mkdir(installed, { recursive: true })
    const component = `{
      name: "RadiusKnob", activation: "eager", web: "knob.tsx",
      props: { value: { type: "number", required: true } },
      markdown: () => "Adjust the radius.",
    }`
    for (const project of [producer, consumer])
      await writeFile(
        join(project, "knob.tsx"),
        `
export default function Knob(props: {value: number; onValueChange(value: number): void}) {
  return <button onClick={() => props.onValueChange(props.value + 1)}>Increase radius</button>
}
`,
      )
    await writeFile(join(producer, "package.json"), '{"name":"component-notes","version":"1.0.0"}')
    await writeFile(
      join(producer, "docs.config.ts"),
      `export default { components: [${component}] }`,
    )
    const shared = "content/pages/guide/_shared/control.mdx"
    await mkdir(join(producer, "content/pages/guide/_shared"))
    await writeFile(
      join(producer, "content/pages/guide/control.mdx"),
      '# Package control\n\n<Include src="./_shared/control.mdx" with={{ label: "Default" }} />',
    )
    await writeFile(
      join(producer, shared),
      `---
title: Package control
props: { label: { type: string }, upstream: { type: number, default: 0 } }
state: { radius: 5 }
derivedState: { displayed: state.radius }
---

## {{props.label}}

Live radius: {{state.displayed}}.

Upstream: {{props.upstream}}.

<RadiusKnob bind:value="state.radius" />
`,
    )
    const wrapper = "content/pages/guide/_shared/wrapper.mdx"
    await writeFile(
      join(producer, wrapper),
      `---
props: { label: { type: string }, upstream: { type: number } }
---

<Include package="component-notes" export="control" key="control" with={{ label: ref("props.label"), upstream: ref("props.upstream") }} />
`,
    )
    const release = await publishDocumentation({
      root: producer,
      output: join(installed, "docs"),
      exports: {
        control: { scope: "guide", id: "control", component: { file: shared } },
        wrapper: { scope: "guide", id: "control", component: { file: wrapper } },
      },
    })
    await writeFile(
      join(installed, "package.json"),
      JSON.stringify({
        ...release.software,
        docsSdk: {
          schemaVersion: 1,
          distribution: "embedded",
          inventoryRevision: release.inventoryRevision,
        },
      }),
    )
    await writeFile(
      join(consumer, "docs.config.ts"),
      `
export default {
  packageIncludes: { "component-notes": { version: "1.0.0", inventoryRevision: "${release.inventoryRevision}" } },
  components: [${component}],
}
`,
    )
    await writeFile(
      join(consumer, "content/pages/guide/start.mdx"),
      `---
state: { upstream: 30 }
---

# Consumer

<RadiusKnob bind:value="state.upstream" />

<Tabs>
<Tab title="Radius">

[Tab setup link](https://example.com/panel)

- Tab setup item

\`\`\`js
console.log("tab setup code")
\`\`\`

<Callout>
<Steps>
<Step>

<Include package="component-notes" export="control" key="one" with={{ label: "First instance" }} />

</Step>
</Steps>
</Callout>

</Tab>
<Tab title="Notes">

The radius control is in the first tab.

<Accordions type="single">
<Accordion id="panel-examples" title="Panel examples">

[Accordion setup link](https://example.com/accordion)

1. Accordion setup item

\`\`\`sh
echo accordion setup code
\`\`\`

<Callout>

<Include package="component-notes" export="control" key="accordion" with={{ label: "Accordion instance" }} />

</Callout>

</Accordion>
</Accordions>

</Tab>
</Tabs>

<Include package="component-notes" export="wrapper" key="two" with={{ label: "Second instance", upstream: ref("state.upstream") }} />
`,
    )
    await buildSite(consumer, { ssr: true })
    server = await serveSite(consumer, { host: "127.0.0.1", port: 0 })
    const response = await page.goto(new URL("guide/start/", server.url).href)
    const html = await response?.text()
    expect(html).toContain("First instance")
    expect(html).toContain("Second instance")
    expect(html?.match(/Live radius: 5\./g)?.length).toBeGreaterThanOrEqual(2)
    const first = page.locator('[data-docs-instance="one"]')
    const second = page.locator('[data-docs-instance="two--control"]')
    await expect(
      page
        .getByRole("tabpanel", { name: "Radius" })
        .getByRole("note")
        .getByRole("heading", { name: "First instance" }),
    ).toBeVisible()
    await expect(second.getByRole("heading", { name: "Second instance" })).toBeVisible()
    await first.getByRole("button", { name: "Increase radius" }).click()
    await expect(first.getByText("Live radius: 6.")).toBeVisible()
    await expect(second.getByText("Live radius: 5.")).toBeVisible()
    await second.getByRole("button", { name: "Increase radius" }).dblclick()
    await expect(second.getByText("Live radius: 7.")).toBeVisible()
    await expect(first.getByText("Live radius: 6.")).toBeVisible()
    await page.getByRole("button", { name: "Increase radius" }).first().click()
    await expect(second.getByText("Upstream: 31.")).toBeVisible()
    await expect(first.getByText("Upstream: 0.")).toBeVisible()
    const radiusPanel = page.getByRole("tabpanel", { name: "Radius" })
    await expect(radiusPanel.getByRole("link", { name: "Tab setup link" })).toBeVisible()
    await expect(
      radiusPanel.getByRole("listitem").filter({ hasText: "Tab setup item" }),
    ).toBeVisible()
    await expect(radiusPanel.locator("pre").filter({ hasText: "tab setup code" })).toBeVisible()
    await page.getByRole("tab", { name: "Notes" }).click()
    const notesPanel = page.getByRole("tabpanel", { name: "Notes" })
    await notesPanel.getByText("Panel examples", { exact: true }).click()
    await expect(notesPanel.getByRole("link", { name: "Accordion setup link" })).toBeVisible()
    await expect(
      notesPanel.getByRole("listitem").filter({ hasText: "Accordion setup item" }),
    ).toBeVisible()
    await expect(
      notesPanel.locator("pre").filter({ hasText: "accordion setup code" }),
    ).toBeVisible()
    const accordion = notesPanel.locator('[data-docs-instance="accordion"]')
    await expect(accordion.getByRole("heading", { name: "Accordion instance" })).toBeVisible()
    await accordion.getByRole("button", { name: "Increase radius" }).click()
    await expect(accordion.getByText("Live radius: 6.")).toBeVisible()
  } finally {
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})
