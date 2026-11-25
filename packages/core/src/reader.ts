import type { Document, Identity, Provenance } from "./model.ts"

export interface Manifest {
  schemaVersion: 1
  buildRevision: string
  documents: {
    key: string
    identity: Document["identity"]
    route: string
    title: string
    mode: Document["mode"]
    template?: Document["template"]
    provenance: Provenance[]
    markdown: string
    sections: { id: string; title?: string; markdown: string; provenance: Provenance[] }[]
  }[]
}

export function documentKey(identity: Identity) {
  return JSON.stringify([identity.scope, identity.id, Object.entries(identity.dimensions ?? {})
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)])
}

export function createReader(manifest: Manifest, readText: (path: string) => Promise<string>) {
  const documents = new Map(manifest.documents.map(document => [document.key, document]))
  const lookup = (identity: Identity) => documents.get(documentKey(identity)) ?? null
  return {
    lookup,
    async read(identity: Identity, sectionId?: string) {
      const document = lookup(identity)
      const target = sectionId === undefined ? document : document?.sections.find(section => section.id === sectionId)
      if (!target) return null
      return { ...target, markdown: await readText(target.markdown) }
    },
  }
}
