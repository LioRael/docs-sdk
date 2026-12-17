import { expect, test } from "@playwright/test"
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { createSemanticLoader, type Manifest } from "@docs-sdk-dev/reader"
import { serveDev } from "../packages/cli/src/dev.ts"

test("a shared reading context selects runnable examples and follows navigation into the Inspector", async ({
  page,
}) => {
  test.setTimeout(90_000)
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/contextual-example-"))
  let server: Awaited<ReturnType<typeof serveDev>> | undefined
  try {
    await mkdir(resolve(root, "site"))
    await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
    await writeFile(
      resolve(root, "content/pages/guide/start.md"),
      "# Start\n\n[Show previews](/guide/play/)\n",
    )
    await writeFile(resolve(root, "content/install.mdx"), '<PackageInstall packages="relay" />')
    await writeFile(resolve(root, "content/diagnostics.md"), "Check the service health report.")
    await writeFile(
      resolve(root, "docs.config.ts"),
      `import { inlineSource } from "@docs-sdk-dev/core/sources";

      import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"
      const variants = [["legacy", "v1"], ["current", "v2"]]
      const template = defineTemplate({ id: "previews", source: "docs.config.ts", sections: [
        { id: "install", title: "Install", build: () => ({ file: "content/install.mdx" }) },
        { id: "diagnostics", title: "Diagnostics", when: { detail: "deep" },
          build: () => ({ file: "content/diagnostics.md" }) },
        { id: "demo", title: "Demo", build: () => variants.map(([name, version]) => ({
          markdown: "Using the " + name + " API.", derivedFrom: ["example:" + name],
          example: { id: name, source: "site/" + name + ".tsx", context: { version, product: "cloud", ...(name === "current" ? { packageManager: "npm" } : {}) } }
        })) }
      ] })
      export default { site: { title: "Examples", url: "https://guide.example" },
        dimensions: {
          detail: { kind: "preference", values: ["brief", "deep"], default: "brief" },
          version: { kind: "preference", values: ["v1", "v2"], default: "v2" },
          product: { kind: "preference", values: ["cloud", "desktop"], default: "cloud" },
          packageManager: { kind: "preference", values: ["npm", "pnpm", "yarn", "bun"], default: "npm" },
        },
        relations: [{ source: "document:guide/start", type: "references", target: "document:guide/play",
          provenance: [{ source: "docs.config.ts" }] }],
        entities: variants.map(([name]) => ({ id: "example:" + name, type: "example", data: { name },
          provenance: [{ source: "site/" + name + ".tsx", range: { start: 1, end: 1 }, evidence: "declared" }] })),
        collections: [
        defineCollection({ id: "previews", scope: "guide", template, from: inlineSource(() => [{ id: "play", title: "Play", data: {} }]) })
      ] }
    `,
    )
    for (const name of ["legacy", "current"]) {
      await writeFile(
        resolve(root, "site/" + name + ".tsx"),
        `export default function Demo(){ return <p>Running ${name} API</p> }`,
      )
    }
    server = await serveDev(root, { port: 0, workbench: true, log() {} })
    const loaded: string[] = []
    page.on("request", (request) => {
      const name = new URL(request.url()).pathname.match(/\/(legacy|current)-[^/]+\.js$/)?.[1]
      if (name) loaded.push(name)
    })
    await page.goto(
      new URL("/guide/start/?ctx.version=v1&ctx.product=cloud&ctx.detail=deep", server.url).href,
    )
    await page.getByRole("link", { name: "Show previews" }).click()
    await expect(page).toHaveTitle("Play · Examples")
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      "https://guide.example/guide/play/",
    )
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "Play")
    await expect(page.getByText("Running legacy API")).toBeVisible()
    expect(loaded).toEqual(["legacy"])
    const guideUrl = page.url()
    await expect(page.getByRole("link", { name: "Inspect this page" })).toHaveCount(0)
    await page.getByRole("button", { name: "Open Docs DevTools" }).click()
    await page
      .getByRole("toolbar", { name: "Docs DevTools" })
      .getByRole("button", { name: "Inspect this page" })
      .click()
    const inspector = page.getByRole("dialog", { name: "Inspect this page" })
    await expect(page).toHaveTitle("Play · Examples")
    await expect(page).toHaveURL(guideUrl)
    await expect(
      inspector.getByRole("heading", { name: "Page resources" }).locator("+ ul"),
    ).toContainText(/Critical CSS for the shell and theme · \/assets\/[^ ]+\.css · [0-9]+ B raw/)
    await expect(page.getByText("site/legacy.tsx:1–1 · declared", { exact: true })).toBeVisible()
    await expect(page.getByRole("heading", { name: "Used by" }).locator("+ ul")).toContainText(
      "document:guide/start → references → document:guide/play",
    )
    await expect(
      page.getByText("section:guide/play#demo → derivedFrom → example:legacy", { exact: true }),
    ).toBeVisible()
    await expect(
      page.getByText(/section:guide\/play#demo@detail=deep · .*no recorded verifier check/),
    ).toBeVisible()
    await expect(
      page.getByRole("heading", { name: "Impact of editing these sources" }).locator("+ ul"),
    ).toContainText("document:guide/play")
    await expect(page.getByText("product = cloud", { exact: true })).toBeVisible()
    await expect(page.getByText("version = v1", { exact: true })).toBeVisible()
    await expect(page.getByText("detail = deep", { exact: true })).toBeVisible()
    await expect(page.getByText("content/diagnostics.md", { exact: true })).toBeVisible()
    const defaultInspection = await page.request.get(
      new URL("/__docs/inspect?route=/guide/play/", server.url).href,
    )
    expect(defaultInspection.status()).toBe(200)
    expect(await defaultInspection.text()).not.toContain("content/diagnostics.md")
    await inspector.getByRole("button", { name: "Close page inspector" }).click()
    await expect(page).toHaveURL(guideUrl)
    await page.goto(
      new URL("/guide/play/?ctx.version=v2&ctx.product=cloud&pm=npm", server.url).href,
    )
    await expect(page.getByText("Running current API")).toBeVisible()
    await expect.poll(() => loaded).toEqual(["legacy", "current"])
    await page.getByRole("tab", { name: "Bun", exact: true }).click()
    await expect(page.getByText("Running current API")).toHaveCount(0)
    await page.getByRole("tab", { name: "npm", exact: true }).click()
    await expect(page.getByText("Running current API")).toBeVisible()
    await page.goto(
      new URL("/guide/play/?ctx.version=v2&ctx.product=desktop&pm=npm", server.url).href,
    )
    await expect(page.getByText(/This example requires/)).toHaveCount(2)
    expect(loaded).toEqual(["legacy", "current"])
    const output = resolve(root, "dist/site")
    const manifest = JSON.parse(
      await readFile(resolve(output, "manifest.json"), "utf8"),
    ) as Manifest
    const facts = createSemanticLoader(manifest.semantic!, (file) =>
      readFile(resolve(output, file), "utf8"),
    )
    const fact = await facts.resolve("section:guide/play#demo", { detail: "deep" })
    expect(fact.status === "exact" && fact.value.data).toMatchObject({
      examples: [
        { id: "legacy", context: { version: "v1", product: "cloud" } },
        { id: "current", context: { version: "v2", product: "cloud", packageManager: "npm" } },
      ],
    })
    expect(await readFile(resolve(output, "guide/play/index.html"), "utf8")).not.toContain(
      "__docs/inspect",
    )
    for (const file of await readdir(resolve(output, "assets"))) {
      if (file.endsWith(".js"))
        expect(await readFile(resolve(output, "assets", file), "utf8")).not.toContain(
          "__docs/inspect",
        )
    }
  } finally {
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})
