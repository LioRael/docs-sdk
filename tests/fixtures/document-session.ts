import { expect, type Page } from "@playwright/test"

export async function expectDocumentSession(page: Page, url: string) {
  const response = await page.goto(url)
  expect(response?.status()).toBe(200)
  const html = await response?.text()
  expect(html?.match(/Derived radius: 8\./g)?.length).toBeGreaterThanOrEqual(2)
  const left = page.locator('[data-docs-instance="left"]')
  const right = page.locator('[data-docs-instance="right"]')
  const increase = left.getByRole("button", { name: "Increase instance radius" })
  await expect(left.getByRole("heading", { name: "Left instance" })).toBeVisible()
  await expect(right.getByRole("heading", { name: "Right instance" })).toBeVisible()
  await increase.click()
  await expect(left.getByText("Derived radius: 9.")).toBeVisible()
  await expect(right.getByText("Derived radius: 8.")).toBeVisible()
  await page.getByRole("button", { name: "Save instance state" }).click()
  await increase.click()
  await expect(left.getByText("Derived radius: 10.")).toBeVisible()
  await page.getByRole("button", { name: "Restore instance state" }).click()
  await expect(left.getByText("Derived radius: 9.")).toBeVisible()
  await expect(right.getByText("Derived radius: 8.")).toBeVisible()
}
