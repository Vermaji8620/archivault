export interface ChunkCountDocument {
  status: string
  chunks?: number | null
}

export function getIndexedChunkTotal(documents: readonly ChunkCountDocument[]) {
  const indexedDocuments = documents.filter((document) => document.status === 'Indexed')
  const countsComplete = indexedDocuments.every((document) => Number.isInteger(document.chunks) && (document.chunks ?? -1) >= 0)
  return countsComplete
    ? indexedDocuments.reduce((total, document) => total + (document.chunks ?? 0), 0)
    : null
}
