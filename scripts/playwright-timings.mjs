import { writeFile } from "node:fs/promises"
import { relative } from "node:path"

export default class TestTimings {
  /** @type {{ file: string, test: string, durationMs: number, status: string, retry: number }[]} */
  rows = []

  /**
   * @param {import("@playwright/test/reporter").TestCase} test
   * @param {import("@playwright/test/reporter").TestResult} result
   */
  onTestEnd(test, result) {
    this.rows.push({
      file: relative(process.cwd(), test.location.file).replaceAll("\\", "/"),
      test: test.titlePath().slice(2).join(" › "),
      durationMs: result.duration,
      status: result.status,
      retry: result.retry,
    })
  }

  async onEnd() {
    const path = process.env.DOCS_PLAYWRIGHT_TIMINGS
    if (path)
      await writeFile(
        path,
        JSON.stringify(this.rows.sort((left, right) => right.durationMs - left.durationMs)) + "\n",
      )
  }
}
