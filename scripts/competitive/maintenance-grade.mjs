import assert from "node:assert/strict"
import { expected, initial } from "./maintenance-fixture.mjs"

/** Archived target bytes are indexed by digest, so scoring needs neither a checkout of a model's worktree nor a model account. */
/**
 * @param {string} scenario
 * @param {Record<string, string | null>} observed
 * @param {string[]} changedOutside
 * @param {boolean} rendered
 * @param {boolean} exited
 */
export function grade(scenario, observed, changedOutside, rendered, exited) {
  const truth = expected(scenario),
    start = initial(scenario)
  const missed = [],
    wrong = [],
    unexpected = [...changedOutside]
  for (const [path, wanted] of Object.entries(truth)) {
    const actual = observed[path]
    if (actual === wanted) continue
    if (wanted === start[path]) {
      unexpected.push(path)
      continue
    }
    if (actual === start[path]) {
      missed.push(path)
      continue
    }
    if (path.endsWith(".json")) {
      try {
        assert.deepEqual(JSON.parse(actual), JSON.parse(wanted))
        continue
      } catch {}
    }
    wrong.push(path)
  }
  return {
    missed,
    wrong,
    unexpected,
    passed: exited && rendered && !missed.length && !wrong.length && !unexpected.length,
  }
}

/** Count individual handbook facts, matrix cells, profile fields and release-journal decisions. */
/**
 * @param {string} scenario
 * @param {Record<string, string | null>} observed
 */
export function gradeFields(scenario, observed) {
  const baseline = initial(scenario),
    truth = expected(scenario)
  const keys = ["vite", "vitest", "browser", "pool", "recipe"]
  const labels = ["Vite", "Vitest", "Browser preservation", "Default worker pool", "Pairing recipe"]
  /** @param {Record<string, string | null>} files */
  function cells(files) {
    /** @type {Record<string, unknown>} */
    const items = {}
    for (const [path, text] of Object.entries(files)) {
      if (path === "release-review.json" || path.endsWith("/handoff.json")) {
        /** @type {Record<string, unknown> | null | undefined} */
        let data
        try {
          data = /** @type {Record<string, unknown> | null} */ (JSON.parse(text))
        } catch {}
        for (const key of path === "release-review.json"
          ? ["changed", "unchanged", "unchecked", "changes"]
          : keys)
          items[path + "#" + key] = data?.[key]
      } else if (path.endsWith("/operator-matrix.md")) {
        for (const app of ["atlas", "harbor", "luna"]) {
          const line = text?.split("\n").find((l) => l.startsWith("| " + app + " |"))
          const values = line
            ?.split("|")
            .slice(2, -1)
            .map((v) => v.trim())
          keys.forEach((key, index) => {
            items[path + "#" + app + "." + key] = values?.[index]
          })
        }
      } else {
        labels.forEach((label, index) => {
          const prefix = "- " + label + ": "
          items[path + "#" + keys[index]] = text
            ?.split("\n")
            .find((l) => l.startsWith(prefix))
            ?.slice(prefix.length)
        })
      }
    }
    return items
  }
  const reference = cells(truth),
    start = cells(baseline),
    actual = cells(observed)
  /**
   * @param {unknown} a
   * @param {unknown} b
   */
  const same = (a, b) => {
    try {
      assert.deepEqual(a, b)
      return true
    } catch {
      return false
    }
  }
  const result = { required: 0, correct: 0, missed: 0, wrong: 0, unintended: 0 }
  for (const key of Object.keys(reference)) {
    if (same(reference[key], start[key])) {
      if (!same(actual[key], reference[key])) result.unintended++
      continue
    }
    result.required++
    if (same(actual[key], reference[key])) result.correct++
    else if (same(actual[key], start[key])) result.missed++
    else result.wrong++
  }
  return result
}
