import assert from "node:assert/strict"
import test from "node:test"
import { summarize, type Trial } from "../scripts/competitive/outcomes.ts"

test("agent comparisons retain failures and unknown costs without scoring reference edits", () => {
  const base: Trial = { arm: "site-files", scenario: "repair", mode: "agent", passed: true }
  const [agents, replay, isolated] = summarize([
    { ...base, durationMs: 100, firstBuild: true, usage: [{ input_tokens: 15, output_tokens: 3 }] },
    {
      ...base,
      durationMs: 300,
      firstBuild: false,
      passed: false,
      failure: "build",
      unsupportedCommandEvidence: 1,
    },
    { ...base, passed: false, failure: "timeout" },
    { ...base, mode: "reference-edit" },
    { ...base, arm: "starlight", passed: false, failure: "harness" },
  ])
  assert.deepEqual(agents, {
    arm: base.arm,
    scenario: "repair",
    mode: "agent",
    count: 3,
    passed: 1,
    failures: { build: 1, timeout: 1 },
    completionRate: 1 / 3,
    observedBuilds: 2,
    firstBuildAndGradeRate: 0.5,
    timedAttempts: 2,
    meanMs: 200,
    attemptsWithUsage: 1,
    meanTokens: 18,
    attemptsToReview: 1,
  })
  assert.equal("completionRate" in replay!, false)
  assert.equal(isolated!.firstBuildAndGradeRate, null)
  assert.equal(isolated!.meanTokens, null)
  assert.equal(isolated!.meanMs, null)
})
