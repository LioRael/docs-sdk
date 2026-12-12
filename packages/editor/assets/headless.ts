import { mountDocumentSurface } from "./document-surface.ts"

export { mountDocumentSurface }
export type { EditSource, FormatState } from "./document-surface.ts"
export type DocumentSurface = NonNullable<ReturnType<typeof mountDocumentSurface>>
export type DocumentSurfaceOptions = Parameters<typeof mountDocumentSurface>[2]
