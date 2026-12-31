/**
 * Split a UTF-16 interval at annotation boundaries, keeping overlapping ranges
 * in input order. Start and end are absolute offsets. End is exclusive.
 */
function splitTextRanges<T extends { start: number; length: number }>(
  offset: number,
  length: number,
  ranges: readonly T[],
) {
  if (length <= 0) {
    return []
  }
  const end = offset + length
  const active = ranges.filter((n) => n.length > 0 && n.start < end && n.start + n.length > offset)
  const cuts = new Set([offset, end])
  for (const n of active) {
    cuts.add(Math.max(n.start, offset))
    cuts.add(Math.min(n.start + n.length, end))
  }
  const stops = [...cuts].sort((a, b) => a - b)
  return stops.slice(0, -1).map((start, i) => ({
    start,
    end: stops[i + 1]!,
    ranges: active.filter((n) => n.start <= start && n.start + n.length > start),
  }))
}

export { splitTextRanges }
