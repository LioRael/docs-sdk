export const buildPhases = [
  "capture",
  "openCaches",
  "loadProject",
  "compile",
  "publish",
  "commitCaches",
] as const

type BuildPhase = (typeof buildPhases)[number]
export type BuildPhaseProfile = Partial<Record<BuildPhase, number>>

export function startBuildPhase(profile: BuildPhaseProfile | undefined, phase: BuildPhase) {
  if (!profile) return
  const started = performance.now()
  return () => {
    profile[phase] = Math.round((performance.now() - started) * 100) / 100
  }
}
