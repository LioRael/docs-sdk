export type Trial = {
  arm: string
  scenario: string
  mode: "agent" | "reference-edit"
  passed: boolean
  failure?: string
  firstBuild?: boolean | null
  durationMs?: number
  usage?: { input_tokens: number; output_tokens: number }[]
  unsupportedCommandEvidence?: number
}

function mean(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null
}

/** Keep replay checks, failed agent turns and framework setup failures distinct. */
export function summarize(results: Trial[]) {
  const rows = new Map<string, Trial[]>()
  for (const trial of results) {
    const key = JSON.stringify([trial.arm, trial.scenario, trial.mode])
    const trials = rows.get(key) ?? []
    trials.push(trial)
    rows.set(key, trials)
  }
  return Array.from(rows.values(), (trials) => {
    const { arm, scenario, mode } = trials[0]!
    const observed = trials.filter((trial) => typeof trial.firstBuild === "boolean")
    const durations = trials.flatMap(({ durationMs }) =>
      typeof durationMs === "number" ? [durationMs] : [],
    )
    const tokens = trials.flatMap(({ usage }) =>
      usage?.length &&
      usage.every(
        (turn) => Number.isFinite(turn?.input_tokens) && Number.isFinite(turn?.output_tokens),
      )
        ? [usage.reduce((sum, turn) => sum + turn.input_tokens + turn.output_tokens, 0)]
        : [],
    )
    const count = trials.length
    const passed = trials.filter((trial) => trial.passed).length
    const failures: Record<string, number> = {}
    for (const trial of trials) {
      if (trial.passed) continue
      const kind = trial.failure ?? "assertions"
      failures[kind] = (failures[kind] ?? 0) + 1
    }
    return {
      arm,
      scenario,
      mode,
      count,
      passed,
      failures,
      ...(mode === "agent" && {
        completionRate: passed / count,
        observedBuilds: observed.length,
        firstBuildAndGradeRate: observed.length
          ? observed.filter((trial) => trial.firstBuild && trial.passed).length / observed.length
          : null,
        timedAttempts: durations.length,
        meanMs: mean(durations),
        attemptsWithUsage: tokens.length,
        meanTokens: mean(tokens),
        attemptsToReview: trials.filter((trial) => trial.unsupportedCommandEvidence).length,
      }),
    }
  })
}
