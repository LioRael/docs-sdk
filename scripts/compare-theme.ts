import { chromium } from "@playwright/test"
import { mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"

const [baseline, candidate, output, profile] = process.argv.slice(2)
if (!baseline || !candidate || !output)
  throw new Error(
    "Usage: bun run test:theme-visual <baseline-site> <candidate-site> <screenshot-directory> [official]",
  )

const fixturePages = [
  { name: "home", path: "/", width: 1280, colorScheme: "light" },
  {
    name: "component",
    path: "/components/version/v1/locale/en/disclosure/",
    width: 1280,
    colorScheme: "dark",
  },
  { name: "guide-mobile", path: "/guide/getting-started/", width: 390, colorScheme: "light" },
] as const

const officialPages = [
  ["authoring", "/zh-CN/site/authoring/"],
  ["table", "/zh-CN/framework/components/content/table/"],
  ["install", "/zh-CN/framework/components/code/package-install/"],
  ["accordion", "/zh-CN/framework/components/disclosure/accordion/"],
].flatMap(([name, path]) =>
  [390, 1440].flatMap((width) =>
    (["light", "dark"] as const).map((colorScheme) => ({
      name: [name, width, colorScheme].join("-"),
      path: path!,
      width,
      colorScheme,
    })),
  ),
)
if (profile !== undefined && profile !== "official") throw new Error("Unknown profile: " + profile)
const pages = profile === "official" ? officialPages : fixturePages

await mkdir(output, { recursive: true })
const browser = await chromium.launch()
try {
  for (const sample of pages) {
    const images: Buffer[] = []
    for (const [label, directory] of [
      ["before", baseline],
      ["after", candidate],
    ] as const) {
      const page = await browser.newPage({
        viewport: { width: sample.width, height: 900 },
        colorScheme: sample.colorScheme,
      })
      await page.route("http://localhost/**", async (route) => {
        const path = new URL(route.request().url()).pathname
        try {
          await route.fulfill({
            path: join(directory, path, path.endsWith("/") ? "index.html" : ""),
          })
        } catch {
          await route.fulfill({ status: 404 })
        }
      })
      const response = await page.goto("http://localhost" + sample.path)
      if (!response?.ok()) throw new Error("Missing " + sample.path + " in " + directory)
      if (profile === "official") {
        await page.getByRole("main").getByRole("heading", { level: 1 }).waitFor()
      } else {
        await page.getByRole("combobox", { name: "Appearance" }).waitFor({ state: "attached" })
      }
      await page.waitForLoadState("networkidle")
      const image = await page.screenshot({ animations: "disabled" })
      images.push(image)
      await writeFile(join(output, sample.name + "-" + label + ".png"), image)
      await page.close()
    }
    const equal = images[0]!.equals(images[1]!)
    console.log(sample.name, equal ? "identical" : "changed")
    if (!equal) process.exitCode = 1
  }
} finally {
  await browser.close()
}
