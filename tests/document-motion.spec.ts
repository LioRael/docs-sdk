import { expect, test } from "@playwright/test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { buildSite } from "@docs-sdk-dev/site/build"
import { servePreview } from "../packages/site/src/dev.js"

for (const renderer of ["solid", "react"] as const) {
  test(`document motion follows the author’s template policy in the ${renderer} Site`, async ({
    page,
  }) => {
    test.setTimeout(120_000)
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/document-motion-"))
    let server: Awaited<ReturnType<typeof servePreview>> | undefined
    try {
      await mkdir(resolve(root, "content/pages"), { recursive: true })
      await writeFile(
        resolve(root, "docs.config.ts"),
        `export default {
          site: { renderer: "${renderer}", theme: { chrome: { selectors: ["mode"] } } },
          dimensions: { mode: { kind: "preference", label: "Mode", values: ["basic", "async"], default: "basic" } },
        }`,
      )
      await writeFile(
        resolve(root, "content/pages/setup.template.ts"),
        `import { defineTemplate } from "@docs-sdk-dev/core/authoring"
export default defineTemplate({
  motion: { on: ["template-navigation", "preview-update"], sections: ["install"] },
  sections: {
    install: { title: "Install", content: "Install the client.\\n\\nVerify the connection." },
    footer: { title: "Next steps", content: "Review the deployment checklist." },
  },
})`,
      )
      const links = "[Standard](/standard/) · [Enterprise](/enterprise/) · [Quiet](/quiet/)"
      await writeFile(
        resolve(root, "content/pages/standard.md"),
        `---\ntitle: Standard\ntemplate: setup\n---\n\n${links}\n`,
      )
      const enterprise = `---
title: Enterprise
template: setup
sections:
  install:
    after: { markdown: "Configure the enterprise proxy." }
---

${links}
`
      await writeFile(resolve(root, "content/pages/enterprise.md"), enterprise)
      await writeFile(
        resolve(root, "content/pages/quiet.md"),
        `---\ntitle: Quiet\ntemplate: setup\npresentation: { motion: false }\n---\n\n${links}\n`,
      )
      await writeFile(
        resolve(root, "content/pages/client.mdx"),
        [
          "# Connecting a client",
          "",
          "<ContextContent>",
          '<When mode="basic">',
          "",
          "Connect with the basic client.",
          "",
          "```ts",
          "const transport = createClient(session)",
          "const keep = readState(session)",
          "```",
          "",
          "</When>",
          '<When mode="async">',
          "",
          "Connect with the asynchronous client.",
          "",
          "```ts",
          "const transport = await createClient(session)",
          "const keep = readState(session)",
          "```",
          "",
          "</When>",
          "</ContextContent>",
        ].join("\n"),
      )
      await writeFile(
        resolve(root, "content/pages/install.mdx"),
        `---
presentation:
  motion: { on: [context], sections: [install], content: [code] }
---

# Package commands

## Install

<PackageInstall packages="@docs-sdk-dev/site @docs-sdk-dev/core" />

## Other commands

<PackageInstall packages="@docs-sdk-dev/reader" />
`,
      )
      await writeFile(
        resolve(root, "content/pages/install-default.mdx"),
        '# Package commands by default\n\n<PackageInstall packages="@docs-sdk-dev/site" />\n',
      )
      await writeFile(
        resolve(root, "content/pages/install-with-preview.mdx"),
        '---\npresentation: { motion: { on: [preview-update] } }\n---\n\n# Package commands with preview motion\n\n<PackageInstall packages="@docs-sdk-dev/site" />\n',
      )
      await writeFile(
        resolve(root, "content/pages/install-quiet.mdx"),
        '---\npresentation: { motion: false }\n---\n\n# Package commands without motion\n\n<PackageInstall packages="@docs-sdk-dev/site" />\n',
      )
      await writeFile(
        resolve(root, "content/pages/files.mdx"),
        [
          "# Files",
          "",
          "<CodeGroup>",
          "",
          '```ts title="one.ts"',
          "export const one = 1",
          "```",
          "",
          '```ts title="two.ts"',
          "export const two = 2",
          "```",
          "",
          "</CodeGroup>",
          "",
          '<PackageInstall packages="example@1 @scope/ui" dev />',
        ].join("\n"),
      )
      await buildSite(root)
      server = await servePreview(root, { host: "127.0.0.1", port: 0 })
      await page.emulateMedia({ reducedMotion: "no-preference" })
      await page.addInitScript(() => {
        const animate = Element.prototype.animate
        const events: { text: string; exit: boolean }[] = []
        const moves: string[] = []
        const exits: string[] = []
        const offsets: string[] = []
        Object.defineProperty(window, "installExits", { value: exits })
        Object.defineProperty(window, "installOffsets", { value: offsets })
        Object.defineProperty(window, "motionEvents", { value: events })
        Object.defineProperty(window, "codeMoves", { value: moves })
        Element.prototype.animate = function (this: Element, ...args) {
          if (this.closest("main"))
            events.push({
              text: this.textContent ?? "",
              exit: this.getAttribute("aria-hidden") === "true",
            })
          const frames = args[0]
          if (
            this.parentElement?.matches("[data-docs-token-motion-layer]") &&
            Array.isArray(frames) &&
            frames[0]?.opacity === 0.9
          )
            exits.push(this.textContent ?? "")
          const translate = Array.isArray(frames) ? frames[0]?.translate : undefined
          if (this.matches("[data-docs-install-motion-word]") && typeof translate === "string")
            offsets.push(translate)
          if (
            this.parentElement?.matches("[data-docs-token-motion-layer]") &&
            Array.isArray(frames) &&
            frames.at(-1)?.translate !== "0 0" &&
            frames.at(-1)?.opacity === undefined
          )
            moves.push(this.textContent ?? "")
          return animate.apply(this, args)
        }
      })
      const events = () =>
        page.evaluate(
          () =>
            (window as Window & { motionEvents?: { text: string; exit: boolean }[] })
              .motionEvents ?? [],
        )
      await page.goto(new URL("/standard/", server.url).href)
      await expect(page.getByRole("switch", { name: "Document motion" })).toHaveCount(0)
      expect(await events()).toEqual([])
      await page.getByRole("link", { name: "Enterprise", exact: true }).first().click()
      await expect
        .poll(events)
        .toContainEqual({ text: "Configure the enterprise proxy.", exit: false })
      await page.getByRole("link", { name: "Standard", exact: true }).first().click()
      await expect
        .poll(events)
        .toContainEqual({ text: "Configure the enterprise proxy.", exit: true })
      await page.getByRole("link", { name: "Enterprise", exact: true }).first().click()
      await expect
        .poll(async () =>
          (await events()).filter(
            ({ exit, text }) => !exit && text === "Configure the enterprise proxy.",
          ),
        )
        .toHaveLength(2)
      const played = await events()
      await page.getByRole("link", { name: "Quiet", exact: true }).first().click()
      await expect(page.getByRole("heading", { name: "Quiet", exact: true })).toBeVisible()
      expect(await events()).toEqual(played)

      await page.emulateMedia({ reducedMotion: "reduce" })
      await page.getByRole("link", { name: "Standard", exact: true }).first().click()
      await page.getByRole("link", { name: "Enterprise", exact: true }).first().click()
      await expect(page.getByText("Configure the enterprise proxy.", { exact: true })).toBeVisible()
      expect(await events()).toEqual(played)

      await page.setViewportSize({ width: 390, height: 844 })
      await page.emulateMedia({ reducedMotion: "no-preference" })
      await page
        .getByText("Configure the enterprise proxy.", { exact: true })
        .evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }))
      await writeFile(
        resolve(root, "content/pages/enterprise.md"),
        enterprise.replace(
          "Configure the enterprise proxy.",
          "Configure the enterprise proxy.\\n\\nCheck the proxy certificate.",
        ),
      )
      await buildSite(root)
      await page.route("**/enterprise/", (route) =>
        route.fulfill({ path: resolve(root, "dist/site/enterprise/index.html") }),
      )
      await page.evaluate(
        () =>
          new Promise<void>((resolve, reject) => {
            const event = new CustomEvent("docs:dev-update", {
              cancelable: true,
              detail: {
                done(result: Promise<unknown>) {
                  void result.then(() => resolve(), reject)
                },
              },
            })
            if (dispatchEvent(event))
              reject(new Error("The Site did not handle the preview update."))
          }),
      )
      await expect(page.getByText("Check the proxy certificate.", { exact: true })).toBeVisible()
      await expect
        .poll(events)
        .toContainEqual({ text: "Check the proxy certificate.", exit: false })
      await expect(page.locator("[data-docs-document-motion-overlay]")).toHaveCount(0)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(new URL("/client/", server.url).href)
      const code = page.locator("main pre code")
      await expect(code).toContainText("transport = createClient(session)")
      await page.getByRole("combobox", { name: "Mode", exact: true }).click()
      await page.getByRole("option", { name: "async", exact: true }).click()
      await expect(code).toContainText("transport = await createClient(session)")
      const moved = await page.evaluate(
        () => (window as Window & { codeMoves?: string[] }).codeMoves ?? [],
      )
      expect(moved).toContain("createClient")
      expect(moved).not.toContain("readState")
      await expect(page.getByText("Connect with the asynchronous client.")).toBeVisible()
      await expect.poll(events).toContainEqual({
        text: "Connect with the asynchronous client.",
        exit: false,
      })
      expect((await events()).some(({ text }) => text === "Connecting a client")).toBe(false)
      await expect(page.locator("[data-docs-token-motion-layer]")).toHaveCount(0)
      await page.goto(new URL("/files/?pm=npm", server.url).href)
      const files = page
        .locator(".docs-tabs[data-docs-code-tabs]:not([data-docs-package-install])")
        .first()
      await files.getByRole("tab", { name: "two.ts" }).click()
      const activeFile = files.getByRole("tabpanel", { name: "two.ts" })
      await expect(activeFile).toContainText("export const two")
      await expect(activeFile.locator("figcaption")).toHaveCount(0)
      await page.evaluate(() => {
        Object.defineProperty(navigator, "clipboard", {
          value: {
            async writeText(text: string) {
              return sessionStorage.setItem("copied", text)
            },
          },
        })
      })
      const copied = () => page.evaluate(() => sessionStorage.getItem("copied"))
      await activeFile.getByRole("button", { name: "Copy" }).click()
      await expect.poll(copied).toBe("export const two = 2\n")
      const commands = page.locator("[data-docs-package-install]")
      for (const [manager, prefix] of Object.entries({
        npm: "npm install",
        pnpm: "pnpm add",
        Yarn: "yarn add",
        Bun: "bun add",
      })) {
        await commands.getByRole("tab", { name: manager, exact: true }).click()
        const panel = commands.getByRole("tabpanel", { name: manager, exact: true })
        await panel.getByRole("button", { name: "Copy" }).click()
        await expect.poll(copied).toBe(prefix + " -D example@1 @scope/ui")
      }
      await page.goto(new URL("/install-default/?pm=npm", server.url).href)
      const defaultTabs = page.getByRole("tablist").first()
      const npm = defaultTabs.getByRole("tab", { name: "npm", exact: true })
      const pnpm = defaultTabs.getByRole("tab", { name: "pnpm", exact: true })
      const hover = defaultTabs.locator(":scope > .islands-hover-indicator[data-visible]")
      await npm.hover()
      await expect(hover).toHaveCSS("opacity", "0")
      await pnpm.hover()
      await expect(hover).toHaveCSS("opacity", "1")
      await expect(npm).toHaveAttribute("aria-selected", "true")

      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto(new URL("/install/?pm=npm", server.url).href)
      const installs = page.locator("main [data-docs-package-install]:not(ul)")
      const install = installs.first()
      await expect(install.locator("[data-docs-install-motion-word]")).toHaveCount(16)
      await expect(installs.nth(1).locator("[data-docs-install-motion-word]")).toHaveCount(0)
      const geometry = () =>
        install.locator('[role="tabpanel"][data-selected] pre > code').evaluate((code) => {
          const offset = code.textContent!.indexOf("@docs-sdk-dev/site")
          const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT)
          let start = 0
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const length = node.textContent!.length
            if (offset >= start && offset < start + length) {
              const range = document.createRange()
              range.setStart(node, offset - start)
              range.setEnd(node, offset - start + 1)
              const { x, y } = range.getBoundingClientRect()
              const {
                x: frameX,
                y: frameY,
                height,
                width,
              } = code.parentElement!.getBoundingClientRect()
              return [x, y, frameX, frameY, height, width]
            }
            start += length
          }
          throw new Error("No package text in the selected command")
        })
      const initial = await geometry()
      const drift = async () =>
        Math.max(
          ...(await geometry())
            .slice(1)
            .map((value, index) => Math.abs(value - initial[index + 1]!)),
        )
      const exits = () =>
        page.evaluate(() => (window as Window & { installExits?: string[] }).installExits ?? [])
      const positions = new Map<string, number>()
      for (const [name, command, leaving] of [
        ["pnpm", "pnpm add", ["npm", "install"]],
        ["Yarn", "yarn add", ["pnpm"]],
        ["Bun", "bun add", ["yarn"]],
        ["npm", "npm install", ["bun", "add"]],
      ] as const) {
        const before = (await exits()).length
        await install.getByRole("tab", { name, exact: true }).click()
        const selected = install.getByRole("tabpanel", { name, exact: true }).locator("code")
        await expect(selected).toHaveText(command + " @docs-sdk-dev/site @docs-sdk-dev/core")
        expect(await drift()).toBeLessThanOrEqual(0.5)
        positions.set(name, (await geometry())[0]!)
        await expect.poll(async () => (await exits()).slice(before)).toEqual(leaving)
      }
      expect(positions.get("Bun")!).toBeLessThan(positions.get("pnpm")!)
      expect(positions.get("pnpm")!).toBeLessThan(initial[0]!)
      expect(positions.get("npm")!).toBe(initial[0]!)
      expect(
        await page.evaluate(() => (window as Window & { codeMoves?: string[] }).codeMoves ?? []),
      ).toContain("@docs-sdk-dev/site")
      const offsets = () =>
        page.evaluate(() => (window as Window & { installOffsets?: string[] }).installOffsets ?? [])
      for (const [from, key, to, incoming] of [
        ["npm", "ArrowRight", "pnpm", "8px 0"],
        ["pnpm", "ArrowLeft", "npm", "-8px 0"],
      ] as const) {
        const before = (await offsets()).length
        await install.getByRole("tab", { name: from, exact: true }).press(key)
        await page.keyboard.press("Enter")
        await expect(install.getByRole("tab", { name: to, exact: true })).toHaveAttribute(
          "aria-selected",
          "true",
        )
        await expect.poll(async () => (await offsets()).slice(before)).toEqual([incoming, incoming])
        expect(await drift()).toBeLessThanOrEqual(0.5)
      }
      await page.emulateMedia({ reducedMotion: "reduce" })
      const before = await exits()
      await install.getByRole("tab", { name: "pnpm", exact: true }).click()
      await expect(install.getByRole("tab", { name: "pnpm", exact: true })).toHaveAttribute(
        "aria-selected",
        "true",
      )
      expect(await drift()).toBeLessThanOrEqual(0.5)
      expect(await exits()).toEqual(before)
      await expect(install.locator("[data-docs-token-motion-layer]")).toHaveCount(0)

      await page.emulateMedia({ reducedMotion: "no-preference" })
      for (const [path, enabled] of [
        ["install-default", true],
        ["install-with-preview", true],
        ["install-quiet", false],
      ] as const) {
        await page.goto(new URL("/" + path + "/?pm=npm", server.url).href)
        const commands = page.locator("main [data-docs-package-install]:not(ul)").first()
        await commands.getByRole("tab", { name: "pnpm", exact: true }).click()
        await expect(commands.getByRole("tabpanel", { name: "pnpm", exact: true })).toContainText(
          "pnpm add @docs-sdk-dev/site",
        )
        if (enabled) await expect.poll(exits).toEqual(["npm", "install"])
        else expect(await exits()).toEqual([])
      }
    } finally {
      await server?.close()
      await rm(root, { recursive: true, force: true })
    }
  })
}
