import type { DocsError } from "@docs-sdk-dev/core"

export function chunkOffset(cursor: string | undefined, scope: string, invalid: () => DocsError) {
  if (cursor === undefined) return 0
  const match = /^([0-9a-f]{64}):([1-9][0-9]{0,14})$/.exec(cursor)
  if (!match || match[1] !== scope) throw invalid()
  return Number(match[2])
}

/** A lookahead byte lets a reader stop before a partially read UTF-8 character. */
export function utf8ChunkEnd(bytes: Uint8Array, maxBytes: number) {
  let end = Math.min(bytes.length, maxBytes)
  if (end < bytes.length) while (end && (bytes[end]! & 0xc0) === 0x80) end--
  return end
}
