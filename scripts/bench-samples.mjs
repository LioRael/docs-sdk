/**
 * Paired benchmarks collect an odd number of measured samples after warm-up.
 * Keep the original observations in trial order alongside the sorted statistics.
 * @param {number[]} samples
 */
export function summarize(samples) {
  const ordered = samples.toSorted((left, right) => left - right)
  return {
    median: ordered[Math.floor(ordered.length / 2)],
    min: ordered[0],
    max: ordered.at(-1),
    samples,
  }
}
