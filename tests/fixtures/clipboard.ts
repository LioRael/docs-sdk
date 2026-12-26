import type { Page } from "@playwright/test"

export async function observeCopy(page: Page, url: string) {
  const context = page.context()
  if (context.browser()?.browserType().name() === "chromium") {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: new URL(url).origin,
    })
    return () => page.evaluate(() => navigator.clipboard.readText())
  }

  // Firefox and WebKit cannot grant clipboard-read here. Record only successful native writes.
  await page.addInitScript(() => {
    const write = navigator.clipboard.writeText.bind(navigator.clipboard)
    navigator.clipboard.writeText = async (text) => {
      await write(text)
      document.body.dataset.testClipboard = text
    }
  })
  return () => page.evaluate(() => document.body.dataset.testClipboard)
}
