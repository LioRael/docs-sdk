import { test, expect } from "@playwright/test"
import { execFile } from "node:child_process"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { promisify } from "node:util"
import metadata from "../packages/openapi/package.json" with { type: "json" }

test("a browser resolves a JSON API's referenced YAML file from a host-owned file collection", async ({
  page,
}) => {
  await mkdir(".docs-sdk", { recursive: true })
  const scratch = await mkdtemp(resolve(".docs-sdk/browser-openapi-"))
  try {
    const entry = resolve(scratch, "entry.mjs"),
      bundle = resolve(scratch, "provider.js")
    await writeFile(entry, 'export { extractOpenApi, apiEntities } from "@docs-sdk-dev/openapi"')
    await promisify(execFile)("bun", [
      "build",
      "--target=browser",
      "--format=esm",
      entry,
      "--outfile",
      bundle,
    ])
    await page.route("https://editor.test/", (route) =>
      route.fulfill({ contentType: "text/html", body: '<input type="file" multiple>' }),
    )
    await page.route("https://editor.test/provider.js", (route) =>
      route.fulfill({ contentType: "text/javascript", path: bundle }),
    )
    await page.goto("https://editor.test/")
    const api = {
      openapi: "3.1.0",
      paths: {
        "/pets": {
          get: {
            operationId: "getPet",
            responses: {
              "200": {
                description: "Pet",
                content: { "application/json": { schema: { $ref: "../模型/Pet.yaml" } } },
              },
            },
          },
        },
      },
    }
    await page.locator("input").setInputFiles([
      { name: "api.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(api)) },
      {
        name: "Pet.yaml",
        mimeType: "application/yaml",
        buffer: Buffer.from("type: object\nproperties:\n  name:\n    type: string\n"),
      },
    ])
    const field = await page.evaluate(async (url) => {
      const [api, model] = document.querySelector("input")!.files!
      const files = new Map([
        ["input/api.json", api!],
        ["模型/Pet.yaml", model!],
      ])
      const provider = (await import(url)) as typeof import("@docs-sdk-dev/openapi")
      const spec = await provider.extractOpenApi(async (path) => {
        const file = files.get(path)!
        const revision = Array.from(
          new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer())),
          (b) => b.toString(16).padStart(2, "0"),
        ).join("")
        return { text: await file.text(), revision }
      }, "input/api.json")
      return provider
        .apiEntities(spec, spec.operations[0]!, { scope: "pets" })
        .entities.find((entity) => entity.type === "field")
    }, "/provider.js")
    expect(field?.id).toBe("field:pets/Pet#name")
    expect(field?.provenance[0]).toMatchObject({
      source: "模型/Pet.yaml",
      range: { start: 3 },
      revision: expect.stringMatching(/^[0-9a-f]{64}$/),
      extractor: { name: metadata.name, version: metadata.version },
    })
  } finally {
    await rm(scratch, { recursive: true, force: true })
  }
})
