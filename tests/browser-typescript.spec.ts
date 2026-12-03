import { test, expect } from "@playwright/test"
import { execFile } from "node:child_process"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { promisify } from "node:util"
import metadata from "../packages/typescript/package.json" with { type: "json" }

test("a browser reads a selected TSX file and extracts public prop evidence on demand", async ({
  page,
}) => {
  await mkdir(".docs-sdk", { recursive: true })
  const scratch = await mkdtemp(resolve(".docs-sdk/browser-typescript-"))
  try {
    const entry = resolve(scratch, "entry.mjs"),
      bundle = resolve(scratch, "provider.js")
    await writeFile(
      entry,
      'export { extractComponent, componentEntities } from "@docs-sdk-dev/typescript"',
    )
    await promisify(execFile)("bun", [
      "build",
      "--target=browser",
      "--format=esm",
      entry,
      "--outfile",
      bundle,
    ])
    await page.route("https://editor.test/", (route) =>
      route.fulfill({ contentType: "text/html", body: '<input type="file">' }),
    )
    await page.route("https://editor.test/provider.js", (route) =>
      route.fulfill({ contentType: "text/javascript", path: bundle }),
    )
    await page.goto("https://editor.test/")
    await page
      .locator("input")
      .setInputFiles({
        name: "badge.tsx",
        mimeType: "text/plain",
        buffer: Buffer.from(
          "interface Props {\n  /** Badge text. */\n  label: string\n}\nexport function Badge(props: Props) { return props.label }",
        ),
      })
    const prop = await page.evaluate(async (moduleUrl) => {
      const file = document.querySelector("input")!.files![0]!
      const provider: typeof import("@docs-sdk-dev/typescript") = await import(moduleUrl)
      const bytes = await file.arrayBuffer()
      const revision = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
        (b) => b.toString(16).padStart(2, "0"),
      ).join("")
      const result = await provider.extractComponent(
        async () => ({ text: await file.text(), revision }),
        { source: file.name, export: "Badge" },
      )
      return provider
        .componentEntities(result, { id: "component:editor/badge" })
        .entities.find((entity) => entity.type === "prop")
    }, "/provider.js")
    expect(prop?.id).toBe("prop:editor/badge#label")
    expect(prop?.data).toMatchObject({
      name: "label",
      type: "string",
      required: true,
      description: "Badge text.",
    })
    expect(prop?.provenance[0]).toMatchObject({
      source: "badge.tsx",
      range: { start: 3, end: 3 },
      revision: expect.stringMatching(/^[0-9a-f]{64}$/),
      extractor: { name: metadata.name, version: metadata.version },
    })
  } finally {
    await rm(scratch, { recursive: true, force: true })
  }
})
