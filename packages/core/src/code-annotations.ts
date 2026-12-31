/** A range of the shown code with a message, such as a type or an error. Offsets are UTF-16 code units. */
export interface CodeAnnotation {
  readonly start: number
  readonly length: number
  readonly text: string
}

/** Type information for one code block. Offsets index into `code`, the code readers see. */
export interface CodeAnnotations {
  /** The code to show. Setup lines an author cut and query markers are gone. */
  readonly code: string
  /** The type of each identifier, shown when a reader points at it. */
  readonly hovers: readonly (CodeAnnotation & { readonly docs?: string })[]
  /** Supplementary plain-text explanations. Overlapping ranges appear together in source order. */
  readonly notes?: readonly CodeAnnotation[]
  /** Types the author asked to show under their line. */
  readonly queries: readonly CodeAnnotation[]
  /** Errors the author expects, underlined and shown under their line. */
  readonly errors: readonly (CodeAnnotation & { readonly code?: number | string })[]
}

/** A fenced code block a code annotator may annotate. `meta` is the rest of the fence's info string. */
export interface CodeAnnotationInput {
  readonly code: string
  readonly language: string
  readonly meta: string
  /** The file the block comes from, for error messages. */
  readonly source?: string
}

/** Annotate a code block at build time, or return undefined to leave it as it is. */
export type CodeAnnotator = (input: CodeAnnotationInput) => CodeAnnotations | undefined
