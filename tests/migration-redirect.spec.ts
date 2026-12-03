import { expect, test } from "@playwright/test"
import { redirectHtml } from "@docs-sdk-dev/core"

test("a static legacy URL carries the original heading fragment through a local migration redirect", async ({
  page,
}) => {
  await page.route("https://migration.test/**", (route) => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({
      contentType: "text/html",
      body:
        path === "/old.html"
          ? redirectHtml("/docs/reference/")
          : '<main><h2 id="details">Details</h2></main>',
    })
  })
  await page.goto("https://migration.test/old.html#details")
  await expect(page).toHaveURL("https://migration.test/docs/reference/#details")
  await expect(page.locator(":target")).toHaveText("Details")
})
