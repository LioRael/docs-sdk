import { DocsError } from "@docs-sdk-dev/core"

export interface Recording {
  url: string
  type: string
  length: number
  title: string
  transcript?: string
}

/** The exporter supplies the byte length and public asset URLs shared by the player and feed. */
export function readRecording(value: unknown, source: string): Recording | undefined {
  if (value === undefined) return
  function fail(field: string, message: string): never {
    throw new DocsError("BLOG_RECORDING", message, { source, field })
  }
  function url(value: unknown, field: string) {
    if (typeof value !== "string" || !URL.canParse(value))
      return fail(field, "Expected an absolute media URL.")
    const target = new URL(value)
    if (target.protocol !== "https:" && target.protocol !== "http:")
      return fail(field, "Expected an HTTP or HTTPS URL.")
    return target.href
  }
  if (!value || typeof value !== "object" || Array.isArray(value))
    return fail("recording", "Expected a recording object.")
  const data = value as Record<string, unknown>
  if (typeof data.type !== "string" || !/^(audio|video)\/[a-z0-9][a-z0-9.+-]*$/i.test(data.type))
    return fail("recording.type", "Expected an audio or video MIME type.")
  if (typeof data.length !== "number" || !Number.isSafeInteger(data.length) || data.length < 0)
    return fail("recording.length", "Expected the file length in bytes.")
  if (typeof data.title !== "string" || !data.title.trim())
    return fail("recording.title", "Expected a recording title.")
  return {
    title: data.title,
    type: data.type.toLowerCase(),
    length: data.length,
    url: url(data.url, "recording.url"),
    ...(data.transcript !== undefined && {
      transcript: url(data.transcript, "recording.transcript"),
    }),
  }
}
