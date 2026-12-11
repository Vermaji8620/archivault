'use client'

import Link from 'next/link'
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion'
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, ChevronsUpDown, Eye, Folder, FolderOpen, LayoutGrid, List, RefreshCw, Search, Sparkles, Upload, UploadCloud, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { Card, EmptyState, FileBadge, Modal, PageHeader, Pill, Progress, Segmented, Skeleton, SourceIcon, StatusBadge, cx, useToast } from '../ui'
import { ApiError, apiRequest } from '../../lib/api'
import type { ApiList } from '../../lib/api'
import { SOURCE_LABEL, formatDate } from '../../lib/data'
import type { Doc, DocType, SourceId } from '../../lib/data'
import { ease, fadeUp, listVariants } from '../../lib/motion'

type Tab = 'all' | 'recent' | 'shared' | 'archived'
type SortKey = 'name' | 'type' | 'source' | 'indexed' | 'status'
type Upload = { id: string; name: string; size: string; progress: number; status: 'Ready' | 'Uploading' | Doc['status']; error?: string }
type ApiDocument = Omit<Doc, 'indexed' | 'size' | 'pages' | 'chunks' | 'author' | 'excerpt' | 'tags'> & {
  indexed?: string | null
  size?: string | null
  pages?: number | null
  chunks?: number | null
  author?: string | null
  excerpt?: string | null
  tags?: Doc['tags'] | null
}

type IngestionResponse = {
  data: {
    document: ApiDocument
    ingestion: { status: Doc['status']; error?: string | null } | null
    duplicate?: boolean
  }
}

type ApiCollection = { key?: string; name: string; count?: number | null; documentIds?: string[] }
type ApiSource = { id: string; name: string }

function sourceLabel(id: string, sourcesById: Map<string, ApiSource>) {
  return SOURCE_LABEL[id as SourceId] ?? sourcesById.get(id)?.name ?? id
}

function inTab(d: Doc, t: Tab) {
  if (t === 'archived') return d.tags.includes('archived')
  if (t === 'all') return true
  if (d.tags.includes('archived')) return false
  return d.tags.includes(t)
}

function extType(name: string): DocType | null {
  const e = name.split('.').pop()?.toUpperCase()
  return e === 'TXT' || e === 'PDF' || e === 'DOCX' || e === 'PPTX' || e === 'XLSX' ? e : null
}

function normalizeDocument(document: ApiDocument): Doc {
  return {
    ...document,
    indexed: document.indexed ?? '',
    size: document.size ?? '—',
    pages: document.pages ?? 0,
    chunks: document.chunks ?? 0,
    author: document.author ?? 'Unknown',
    excerpt: document.excerpt ?? '',
    tags: document.tags ?? [],
  }
}

function DocumentListSkeleton() {
  return (
    <div role="status" aria-label="Loading documents" className="overflow-x-auto rounded-2xl border border-line-soft">
      <span className="sr-only">Loading documents</span>
      <table aria-hidden="true" className="w-full min-w-[860px] border-collapse text-sm">
        <thead><tr className="bg-canvas/70 text-left text-xs text-ink-muted"><th className="px-4 py-3">Document Name</th><th className="px-4 py-3">File Type</th><th className="px-4 py-3">Data Source</th><th className="px-4 py-3">Date Indexed</th><th className="px-4 py-3">Processing Status</th><th className="px-4 py-3 text-right">Actions</th></tr></thead>
        <tbody>{[0, 1, 2, 3, 4].map((row) => <tr key={row} className="border-t border-line-soft"><td className="px-4 py-3"><div className="flex items-center gap-3"><Skeleton className="h-10 w-10 flex-none rounded-xl" /><span className="flex flex-1 flex-col gap-2"><Skeleton className="h-3 w-3/5" /><Skeleton className="h-2.5 w-2/5" /></span></div></td><td className="px-4 py-3"><Skeleton className="h-3 w-10" /></td><td className="px-4 py-3"><div className="flex items-center gap-2"><Skeleton className="h-7 w-7 rounded-full" /><Skeleton className="h-3 w-20" /></div></td><td className="px-4 py-3"><Skeleton className="h-3 w-20" /></td><td className="px-4 py-3"><Skeleton className="h-6 w-24 rounded-full" /></td><td className="px-4 py-3"><div className="flex justify-end gap-1"><Skeleton className="h-9 w-9 rounded-full" /><Skeleton className="h-9 w-9 rounded-full" /><Skeleton className="h-9 w-9 rounded-full" /></div></td></tr>)}</tbody>
      </table>
    </div>
  )
}

function DocumentGridSkeleton() {
  return (
    <div role="status" aria-label="Loading documents" className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
      <span className="sr-only">Loading documents</span>
      {[0, 1, 2, 3, 4, 5].map((item) => <div key={item} aria-hidden="true" className="card flex min-h-[206px] flex-col gap-4 p-4"><div className="flex items-start justify-between gap-3"><Skeleton className="h-12 w-12 rounded-xl" /><Skeleton className="h-6 w-20 rounded-full" /></div><div className="flex flex-col gap-2"><Skeleton className="h-4 w-4/5" /><Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-3/4" /></div><div className="mt-auto flex items-center justify-between border-t border-line-soft pt-3"><Skeleton className="h-3 w-24" /><Skeleton className="h-3 w-20" /></div></div>)}
    </div>
  )
}

export default function Documents({ requestedDocumentId }: { requestedDocumentId?: string } = {}) {
  const toast = useToast()
  const [docs, setDocs] = useState<Doc[]>([])
  const [folders, setFolders] = useState<string[]>([])
  const [collections, setCollections] = useState<ApiCollection[]>([])
  const [collectionsError, setCollectionsError] = useState('')
  const [sources, setSources] = useState<ApiSource[]>([])
  const [archiveBusyIds, setArchiveBusyIds] = useState<Set<string>>(() => new Set())
  const archiveBusyIdsRef = useRef(new Set<string>())
  const [retryBusyIds, setRetryBusyIds] = useState<Set<string>>(() => new Set())
  const retryBusyIdsRef = useRef(new Set<string>())
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reload, setReload] = useState(0)
  const [tab, setTab] = useState<Tab>('all')
  const [folder, setFolder] = useState<string | null>(null)
  const [selectedCollectionKey, setSelectedCollectionKey] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [src, setSrc] = useState('all')
  const [type, setType] = useState('all')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'indexed', dir: -1 })
  const [view, setView] = useState<'list' | 'grid'>('list')
  const [preview, setPreview] = useState<Doc | null>(null)
  const documentLinkHandled = useRef<string | null>(null)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploads, setUploads] = useState<Upload[]>([])
  const [stagedFiles, setStagedFiles] = useState<File[]>([])
  const [uploadFolder, setUploadFolder] = useState('Engagements')
  const [uploadCollectionKey, setUploadCollectionKey] = useState('Cross-border data matters')
  const [uploading, setUploading] = useState(false)
  const [drag, setDrag] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setLoadError('')

    const folderRequest = apiRequest<ApiList<{ name: string }>>('/api/folders')
      .then(({ data }) => setFolders(data.map((item) => item.name)))
      .catch(() => undefined)
    const collectionRequest = apiRequest<ApiList<ApiCollection>>('/api/collections')
      .then(({ data }) => {
        setCollections(data.filter((item) => typeof item.name === 'string' && item.name.trim()))
        setCollectionsError('')
      })
      .catch((error: unknown) => {
        setCollections([])
        setCollectionsError(error instanceof ApiError ? error.message : 'Collections could not be loaded.')
      })
    const sourceRequest = apiRequest<ApiList<ApiSource>>('/api/sources')
      .then(({ data }) => setSources(data))
      .catch(() => setSources([]))

    try {
      const documentResult = await apiRequest<ApiList<ApiDocument>>('/api/documents')
      const loadedDocuments = documentResult.data.map(normalizeDocument)
      setDocs(loadedDocuments)
      const fallbackFolders = [...new Set(loadedDocuments.map((document) => document.folder).filter(Boolean))]
      setFolders((current) => current.length ? current : fallbackFolders)
    } catch (error) {
      setLoadError(error instanceof ApiError ? error.message : 'Documents could not be loaded. Check your connection and try again.')
    } finally {
      setLoading(false)
    }

    void Promise.all([folderRequest, collectionRequest, sourceRequest])
  }, [])

  useEffect(() => { void loadData() }, [loadData, reload])

  useEffect(() => {
    if (loading || !requestedDocumentId || documentLinkHandled.current === requestedDocumentId) return
    documentLinkHandled.current = requestedDocumentId
    const document = docs.find((item) => item.id === requestedDocumentId)
    if (document) setPreview(document)
  }, [docs, loading, requestedDocumentId])

  const sourcesById = useMemo(() => new Map(sources.map((source) => [source.id, source] as const)), [sources])
  const sourceOptions = useMemo(() => {
    const sourceIds = new Set([...sources.map((source) => source.id), ...docs.map((document) => document.source)])
    return [...sourceIds]
      .map((id) => ({ id, label: sourceLabel(id, sourcesById) }))
      .sort((a, b) => a.label.localeCompare(b.label))
  }, [docs, sources, sourcesById])

  const selectedCollection = collections.find((collection) => (collection.key ?? collection.name) === selectedCollectionKey) ?? null
  const selectedCollectionDocumentIds = useMemo(() => new Set(selectedCollection?.documentIds ?? []), [selectedCollection])

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return docs
      .filter((document) => !selectedCollectionKey || selectedCollectionDocumentIds.has(document.id))
      .filter((d) => (!folder || d.folder === folder) && inTab(d, tab))
      .filter((d) => !needle || d.name.toLowerCase().includes(needle) || d.author.toLowerCase().includes(needle))
      .filter((d) => (src === 'all' || d.source === src) && (type === 'all' || d.type === type) && (status === 'all' || d.status === status))
      .sort((a, b) => {
        const value = (document: Doc) => sort.key === 'source'
          ? sourceLabel(document.source, sourcesById)
          : sort.key === 'indexed' && document.status !== 'Indexed'
            ? ''
            : document[sort.key]
        const av = value(a)
        const bv = value(b)
        return av < bv ? -sort.dir : av > bv ? sort.dir : 0
      })
  }, [docs, tab, folder, selectedCollectionKey, selectedCollectionDocumentIds, q, src, type, status, sort, sourcesById])

  const counts = { all: docs.filter((d) => inTab(d, 'all')).length, recent: docs.filter((d) => inTab(d, 'recent')).length, shared: docs.filter((d) => inTab(d, 'shared')).length, archived: docs.filter((d) => inTab(d, 'archived')).length }
  const filtered = !!(q || src !== 'all' || type !== 'all' || status !== 'all' || selectedCollectionKey)
  const clear = () => { setQ(''); setSrc('all'); setType('all'); setStatus('all'); setSelectedCollectionKey(null) }

  const toggleSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === 'indexed' ? -1 : 1 }))

  const toggleArchive = async (d: Doc) => {
    if (archiveBusyIdsRef.current.has(d.id)) return
    const arch = d.tags.includes('archived')
    archiveBusyIdsRef.current.add(d.id)
    setArchiveBusyIds(new Set(archiveBusyIdsRef.current))
    try {
      const result = await apiRequest<{ data: ApiDocument }>(`/api/documents/${encodeURIComponent(d.id)}/archive`, {
        method: 'PATCH',
        body: JSON.stringify({ archived: !arch }),
      })
      const updated = normalizeDocument(result.data)
      setDocs((all) => all.map((document) => document.id === d.id ? updated : document))
      setPreview((current) => current?.id === d.id ? updated : current)
      toast(arch ? `Restored “${d.name}”` : `Archived “${d.name}”`)
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'The document archive change could not be saved.')
    } finally {
      archiveBusyIdsRef.current.delete(d.id)
      setArchiveBusyIds(new Set(archiveBusyIdsRef.current))
    }
  }

  const retryDocument = async (d: Doc) => {
    if (retryBusyIdsRef.current.has(d.id)) return
    retryBusyIdsRef.current.add(d.id)
    setRetryBusyIds(new Set(retryBusyIdsRef.current))
    try {
      const result = await apiRequest<{ data: { document: ApiDocument } }>(`/api/documents/${encodeURIComponent(d.id)}/retry`, { method: 'POST' })
      const updated = normalizeDocument(result.data.document)
      setDocs((all) => all.map((document) => document.id === d.id ? updated : document))
      setPreview((current) => current?.id === d.id ? updated : current)
      toast(updated.status === 'Indexed' ? `Indexed “${d.name}”` : `Retry failed for “${d.name}”`)
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'The document could not be retried.')
    } finally {
      retryBusyIdsRef.current.delete(d.id)
      setRetryBusyIds(new Set(retryBusyIdsRef.current))
    }
  }

  const addFiles = (files: FileList | null) => {
    if (!files?.length || uploading) return
    const list = Array.from(files).slice(0, Math.max(0, 8 - stagedFiles.length))
    const items = list.map((f) => ({ id: `upload-${crypto.randomUUID()}`, name: f.name, size: f.size > 1e6 ? (f.size / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(f.size / 1e3)) + ' KB', progress: 0, status: 'Ready' as const }))
    setStagedFiles((current) => [...current, ...list])
    setUploads((current) => [...current, ...items])
  }

  const discardUploads = () => {
    if (uploading) return
    setStagedFiles([])
    setUploads([])
    setUploadOpen(false)
  }

  const uploadFiles = async () => {
    if (!stagedFiles.length || uploading) return
    setUploading(true)
    const list = stagedFiles
    const items = uploads
    const failedUploads: string[] = []
    for (const [index, file] of list.entries()) {
      const item = items[index]
      const updateUpload = (patch: Partial<Upload>) => setUploads((current) => current.map((upload) => upload.id === item.id ? { ...upload, ...patch } : upload))
      try {
        const fileType = extType(file.name)
        if (!fileType) throw new Error('Choose a TXT, PDF, DOCX, PPTX or XLSX file.')
        if (file.size > 100 * 1024 * 1024) throw new Error('Files must be 100 MB or smaller.')
        if (fileType === 'TXT' && file.size > 128 * 1024) throw new Error('Text files must be 128 KB or smaller.')
        updateUpload({ progress: 55, status: 'Uploading' })
        const form = new FormData()
        form.append('file', file)
        form.append('folder', uploadFolder)
        form.append('collection', uploadCollectionKey)
        form.append('idempotencyKey', crypto.randomUUID())
        const result = await apiRequest<IngestionResponse>('/api/ingestion', {
          method: 'POST',
          body: form,
        })
        const saved = normalizeDocument(result.data.document)
        if (saved.status === 'Failed') failedUploads.push(`${file.name}: ${result.data.ingestion?.error || saved.excerpt || 'The document could not be indexed.'}`)
        setDocs((current) => [saved, ...current.filter((document) => document.id !== saved.id)])
        if (result.data.duplicate) toast(`“${file.name}” was already uploaded in this workspace.`)
        updateUpload({
          progress: 100,
          status: saved.status,
          error: saved.status === 'Failed' ? result.data.ingestion?.error || saved.excerpt || 'The document could not be indexed.' : undefined,
        })
      } catch (error) {
        const message = error instanceof Error ? error.message : 'The document could not be saved.'
        failedUploads.push(`${file.name}: ${message}`)
        updateUpload({ progress: 0, status: 'Failed', error: message })
      }
    }
    setStagedFiles([])
    setUploading(false)
    setUploads([])
    setUploadOpen(false)
    if (failedUploads.length) {
      const remaining = failedUploads.length - 1
      toast(`${failedUploads[0]}${remaining > 0 ? ` (${remaining} more failed)` : ''}`)
    }
    await loadData()
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDrag(false)
    if (uploading) return
    addFiles(e.dataTransfer.files)
  }

  const SortHead = ({ k, children, className }: { k: SortKey; children: string; className?: string }) => (
    <th className={cx('whitespace-nowrap px-4 py-3 font-semibold', className)} aria-sort={sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button onClick={() => toggleSort(k)} className="inline-flex items-center gap-1 rounded hover:text-ink">
        {children}
        {sort.key === k ? sort.dir === 1 ? <ArrowUp size={13} /> : <ArrowDown size={13} /> : <ChevronsUpDown size={13} className="opacity-50" />}
      </button>
    </th>
  )

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Documents"
        subtitle="Everything ArchiVault has indexed from your connected sources, organised by folder and collection."
        actions={<motion.button whileTap={{ scale: 0.97 }} className="btn-primary" onClick={() => setUploadOpen(true)}><Upload size={16} /> Upload documents</motion.button>}
      />

      <motion.div variants={fadeUp} className="flex flex-wrap items-center justify-between gap-3">
        <div className="-mx-1 max-w-full overflow-x-auto px-1 scrollbar-none">
          <Segmented
            label="Document views"
            value={folder ? ('' as Tab) : tab}
            onChange={(t) => { setTab(t); setFolder(null) }}
            options={(['all', 'recent', 'shared', 'archived'] as Tab[]).map((t) => ({ value: t, label: <>{{ all: 'All Documents', recent: 'Recent', shared: 'Shared', archived: 'Archived' }[t]} <span className="text-ink-muted">{counts[t]}</span></> }))}
          />
        </div>
        <Segmented label="Layout" size="sm" value={view} onChange={setView} options={[{ value: 'list', label: <><List size={15} /> <span className="sr-only sm:not-sr-only">List</span></> }, { value: 'grid', label: <><LayoutGrid size={15} /> <span className="sr-only sm:not-sr-only">Grid</span></> }]} />
      </motion.div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <Card hover={false} className="p-3 lg:sticky lg:top-24 lg:w-64 lg:flex-none">
          <p className="eyebrow px-3 pb-2 pt-2">Folders</p>
          <div className="flex gap-1 overflow-x-auto scrollbar-none lg:flex-col">
            {folders.map((f) => {
              const on = folder === f
              const Icon = on ? FolderOpen : Folder
              return (
                <button key={f} onClick={() => { setSelectedCollectionKey(null); setFolder(on ? null : f) }} className={cx('flex min-h-[40px] flex-none items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition-colors lg:w-full', on ? 'bg-brand-50 text-brand-600' : 'text-ink-2 hover:bg-canvas')}>
                  <Icon size={16} /> <span className="flex-1 whitespace-nowrap text-left">{f}</span>
                  <span className="text-xs text-ink-muted">{docs.filter((d) => d.folder === f && inTab(d, tab)).length}</span>
                </button>
              )
            })}
          </div>
          <p className="eyebrow px-3 pb-2 pt-5">Collections</p>
          <div className="flex gap-1 overflow-x-auto scrollbar-none lg:flex-col">
            {collectionsError ? (
              <p className="px-3 py-2 text-xs text-ink-muted">Collections unavailable.</p>
            ) : collections.length === 0 ? (
              <p className="px-3 py-2 text-xs text-ink-muted">No collections yet.</p>
            ) : collections.map((collection) => {
              const collectionKey = collection.key ?? collection.name
              const selected = selectedCollectionKey === collectionKey
              return <button key={collectionKey} type="button" aria-pressed={selected} onClick={() => { setFolder(null); setSelectedCollectionKey((current) => current === collectionKey ? null : collectionKey) }} className={cx('flex min-h-[40px] flex-none items-center gap-2.5 rounded-xl px-3 text-sm text-left transition-colors lg:w-full', selected ? 'bg-brand-50 text-brand-600' : 'text-ink-2 hover:bg-canvas')}>
                <span className="h-2.5 w-2.5 flex-none rounded-[4px] bg-brand-200" />
                <span className="flex-1 whitespace-nowrap text-left">{collection.name}</span>
                <span className="text-xs text-ink-muted">{collection.documentIds?.length ?? '—'}</span>
              </button>
            })}
          </div>
        </Card>

        <Card hover={false} className="min-w-0 flex-1 p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-[2_1_260px]">
              <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted" />
              <label htmlFor="doc-q" className="sr-only">Search documents</label>
              <input id="doc-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or author…" className="input pl-10" />
            </div>
            {[
              { id: 'f-src', label: 'Data source', v: src, set: setSrc, opts: [{ value: 'all', label: 'All sources' }, ...sourceOptions.map((source) => ({ value: source.id, label: source.label }))] },
              { id: 'f-type', label: 'File type', v: type, set: setType, opts: [{ value: 'all', label: 'All types' }, ...['PDF', 'DOCX', 'PPTX', 'XLSX', 'TXT'].map((value) => ({ value, label: value }))] },
              { id: 'f-status', label: 'Status', v: status, set: setStatus, opts: [{ value: 'all', label: 'Any status' }, ...['Indexed', 'Processing', 'Queued', 'Failed'].map((value) => ({ value, label: value }))] },
            ].map((f) => (
              <div key={f.id} className="flex-[1_1_150px]">
                <label htmlFor={f.id} className="sr-only">{f.label}</label>
                <select id={f.id} value={f.v} onChange={(e) => f.set(e.target.value)} className="select">
                  {f.opts.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </div>
            ))}
            {view === 'grid' && (
              <div className="flex-[1_1_150px]">
                <label htmlFor="f-sort" className="sr-only">Sort by</label>
                <select id="f-sort" value={sort.key + ':' + sort.dir} onChange={(e) => { const [k, d] = e.target.value.split(':'); setSort({ key: k as SortKey, dir: Number(d) as 1 | -1 }) }} className="select">
                  <option value="indexed:-1">Newest first</option>
                  <option value="indexed:1">Oldest first</option>
                  <option value="name:1">Name A–Z</option>
                  <option value="name:-1">Name Z–A</option>
                </select>
              </div>
            )}
          </div>

          <div className="mt-4 flex items-center justify-between text-[13px] text-ink-muted">
            <span><strong className="font-semibold text-ink">{selectedCollection?.name ?? folder ?? { all: 'All Documents', recent: 'Recent', shared: 'Shared', archived: 'Archived' }[tab]}</strong> · {loading ? 'Loading documents…' : `${rows.length} document${rows.length === 1 ? '' : 's'}`}</span>
            {filtered && <button onClick={clear} className="font-medium text-brand-600 hover:underline">Clear filters</button>}
          </div>

          <div className="mt-3">
            {loadError ? (
              <EmptyState icon={<Search size={22} />} title="Documents unavailable" body={loadError} action={<button className="btn-secondary" onClick={() => setReload((n) => n + 1)}>Try again</button>} />
            ) : loading ? (
              view === 'list' ? <DocumentListSkeleton /> : <DocumentGridSkeleton />
            ) : rows.length === 0 ? (
              <EmptyState icon={<Search size={22} />} title={selectedCollection && !selectedCollection.documentIds?.length ? 'No documents assigned' : 'No documents match'} body={selectedCollection && !selectedCollection.documentIds?.length ? 'This collection does not have document membership saved yet.' : 'Try another search term or clear the filters. You can also ask the AI Knowledge Search a question instead.'} action={<button className="btn-secondary" onClick={clear}>Clear filters</button>} />
            ) : view === 'list' ? (
              <div className="overflow-x-auto rounded-2xl border border-line-soft">
                <table className="w-full min-w-[860px] border-collapse text-sm">
                  <thead>
                    <tr className="bg-canvas/70 text-left text-xs text-ink-muted">
                      <SortHead k="name">Document Name</SortHead>
                      <SortHead k="type">File Type</SortHead>
                      <SortHead k="source">Data Source</SortHead>
                      <SortHead k="indexed">Date Indexed</SortHead>
                      <SortHead k="status">Processing Status</SortHead>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <motion.tbody variants={listVariants} initial="initial" animate="enter">
                    <AnimatePresence initial={false}>
                      {rows.map((d) => (
                        <motion.tr key={d.id} layout="position" variants={fadeUp} initial="initial" animate="enter" exit={{ opacity: 0, transition: { duration: 0.15 } }} className="group border-t border-line-soft transition-colors hover:bg-canvas/60">
                          <td className="px-4 py-3">
                            <button onClick={() => setPreview(d)} className="flex w-full items-center gap-3 text-left">
                              <FileBadge type={d.type} />
                              <span className="min-w-0 break-words">
                                <span className="block font-medium text-ink group-hover:text-brand-600">{d.name}</span>
                                <span className="text-xs text-ink-muted">{d.folder} · {d.size}</span>
                              </span>
                            </button>
                          </td>
                          <td className="px-4 py-3 text-ink-2">{d.type}</td>
                          <td className="px-4 py-3">
                            <span className="flex items-center gap-2 text-ink-2">
                              <SourceIcon id={d.source} size={26} />
                              <span className="whitespace-nowrap">{d.source === 'upload' ? <>Workspace<br />Upload</> : sourceLabel(d.source, sourcesById)}</span>
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-ink-2">{d.status === 'Indexed' && d.indexed ? formatDate(d.indexed) : 'Not indexed'}</td>
                          <td className="px-4 py-3"><StatusBadge status={d.status} /></td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <div className="flex flex-nowrap justify-end">
                              <button className="icon-btn" onClick={() => setPreview(d)} aria-label={`Preview ${d.name}`}><Eye size={16} /></button>
                              <Link className="icon-btn" href="/search" aria-label={`Ask about ${d.name}`}><Sparkles size={16} /></Link>
                              {d.status === 'Failed' && d.hasStoredFile && <button className="icon-btn" disabled={retryBusyIds.has(d.id)} onClick={() => void retryDocument(d)} aria-label={`Retry ${d.name}`} title="Retry upload"><RefreshCw size={16} /></button>}
                              <button className="icon-btn" disabled={archiveBusyIds.has(d.id)} onClick={() => void toggleArchive(d)} aria-label={d.tags.includes('archived') ? `Restore ${d.name}` : `Archive ${d.name}`}>
                                {d.tags.includes('archived') ? <ArchiveRestore size={16} /> : <Archive size={16} />}
                              </button>
                            </div>
                          </td>
                        </motion.tr>
                      ))}
                    </AnimatePresence>
                  </motion.tbody>
                </table>
              </div>
            ) : (
              <LayoutGroup>
                <motion.div variants={listVariants} initial="initial" animate="enter" className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
                  <AnimatePresence initial={false}>
                    {rows.map((d) => (
                      <motion.button key={d.id} layout variants={fadeUp} initial="initial" animate="enter" exit={{ opacity: 0, scale: 0.96 }} whileHover={{ y: -3 }} onClick={() => setPreview(d)} className="card card-hover flex flex-col gap-4 p-4 text-left">
                        <div className="flex items-start justify-between gap-3">
                          <FileBadge type={d.type} size="lg" />
                          <StatusBadge status={d.status} />
                        </div>
                        <div>
                          <p className="font-semibold leading-snug">{d.name}</p>
                          <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-ink-muted">{d.excerpt}</p>
                        </div>
                        <div className="mt-auto flex items-center justify-between border-t border-line-soft pt-3 text-xs text-ink-muted">
                          <span className="flex items-center gap-1.5"><SourceIcon id={d.source} size={22} /> {sourceLabel(d.source, sourcesById)}</span>
                          <span>{d.status === 'Indexed' && d.indexed ? formatDate(d.indexed) : 'Not indexed'}</span>
                        </div>
                      </motion.button>
                    ))}
                  </AnimatePresence>
                </motion.div>
              </LayoutGroup>
            )}
          </div>
        </Card>
      </div>

          <p className="text-xs text-ink-muted">Original uploads, extracted text, indexing status and archive changes are stored in this workspace. PDF and Office files are processed for searchable text; scanned image-only files need OCR.</p>

      {/* Preview drawer */}
      <AnimatePresence>
        {preview && (
          <motion.div className="fixed inset-0 z-50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/40" onClick={() => setPreview(null)} />
            <motion.aside
              role="dialog"
              aria-label={`Preview of ${preview.name}`}
              initial={{ x: '100%' }}
              animate={{ x: 0, transition: { duration: 0.4, ease } }}
              exit={{ x: '100%', transition: { duration: 0.25, ease } }}
              className="absolute inset-y-0 right-0 flex w-full max-w-[460px] flex-col overflow-y-auto bg-surface shadow-lift"
            >
              <div className="flex items-center justify-between border-b border-line-soft px-6 py-4">
                <span className="eyebrow">Document preview</span>
                <button className="icon-btn -mr-2" onClick={() => setPreview(null)} aria-label="Close preview"><X size={18} /></button>
              </div>
              <motion.div variants={listVariants} initial="initial" animate="enter" className="flex flex-col gap-6 p-6">
                <motion.div variants={fadeUp} className="flex gap-4">
                  <FileBadge type={preview.type} size="lg" />
                  <div>
                    <h2 className="text-lg font-semibold leading-snug">{preview.name}</h2>
                    <div className="mt-2"><StatusBadge status={preview.status} /></div>
                  </div>
                </motion.div>
                <motion.div variants={fadeUp} className="relative overflow-hidden rounded-2xl border border-line bg-canvas p-6">
                  <div className="mx-auto flex aspect-[3/4] max-w-[220px] flex-col gap-2 rounded-lg bg-surface p-5 shadow-card">
                    <div className="h-2.5 w-3/4 rounded bg-ink/80" />
                    <div className="mb-2 h-2 w-1/2 rounded bg-line" />
                    {Array.from({ length: 9 }).map((_, i) => <div key={i} className="h-1.5 rounded bg-line-soft" style={{ width: `${70 + ((i * 37) % 30)}%` }} />)}
                    <div className="mt-2 h-14 rounded bg-brand-50" />
                  </div>
                </motion.div>
                <motion.div variants={fadeUp}>
                  <p className="eyebrow mb-2">Searchable excerpt</p>
                  <p className="rounded-2xl border border-line p-4 text-sm leading-relaxed text-ink-2">{preview.excerpt}</p>
                </motion.div>
                <motion.dl variants={fadeUp} className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2.5 text-sm">
                  <dt className="text-ink-muted">Data source</dt><dd className="flex items-center gap-2"><SourceIcon id={preview.source} size={22} /> {sourceLabel(preview.source, sourcesById)}</dd>
                  <dt className="text-ink-muted">Folder</dt><dd>{preview.folder}</dd>
                  <dt className="text-ink-muted">Author</dt><dd>{preview.author}</dd>
                  <dt className="text-ink-muted">Date indexed</dt><dd>{preview.status === 'Indexed' && preview.indexed ? formatDate(preview.indexed) : 'Not indexed'}</dd>
                  <dt className="text-ink-muted">Pages · Chunks</dt><dd>{preview.pages || '—'} · {preview.chunks || '—'}</dd>
                  <dt className="text-ink-muted">Size</dt><dd>{preview.size}</dd>
                </motion.dl>
                <motion.div variants={fadeUp} className="flex flex-wrap gap-3">
                  <Link href="/search" className="btn-primary flex-1 whitespace-nowrap"><Sparkles size={16} /> Ask AI</Link>
                  {preview.status === 'Failed' && preview.hasStoredFile && <button className="btn-secondary flex-1 whitespace-nowrap" disabled={retryBusyIds.has(preview.id)} onClick={() => void retryDocument(preview)}><RefreshCw size={16} /> Retry</button>}
                  <button className="btn-secondary flex-1 whitespace-nowrap" disabled={archiveBusyIds.has(preview.id)} onClick={() => void toggleArchive(preview)}>{preview.tags.includes('archived') ? <><ArchiveRestore size={16} /> Restore</> : <><Archive size={16} /> Archive</>}</button>
                </motion.div>
              </motion.div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Upload */}
      <Modal open={uploadOpen} onClose={discardUploads} title="Upload documents">
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
          className={cx('flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors', drag ? 'border-brand bg-brand-50' : 'border-brand-200 bg-canvas')}
        >
          <motion.span animate={{ y: drag ? -4 : 0, scale: drag ? 1.08 : 1 }} className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface text-brand shadow-card"><UploadCloud size={26} /></motion.span>
          <p className="text-[15px] font-semibold">Drag files here, or browse</p>
          <p className="text-[13px] text-ink-muted">Upload TXT files up to 128 KB, or PDF, DOCX, PPTX and XLSX files up to 100 MB. Original files are stored for retry; scanned image-only files are not indexed because OCR is not configured.</p>
          <button type="button" className="btn-primary mt-1" disabled={uploading} onClick={() => fileRef.current?.click()}>Browse files</button>
          <input ref={fileRef} type="file" multiple accept=".txt,.pdf,.docx,.pptx,.xlsx" className="sr-only" onChange={(e) => { void addFiles(e.target.files); e.target.value = '' }} />
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-2">Folder
            <select className="select" value={uploadFolder} disabled={uploading} onChange={(e) => setUploadFolder(e.target.value)}>
              {folders.map((name) => <option key={name} value={name}>{name}</option>)}
              {!folders.includes(uploadFolder) && <option value={uploadFolder}>{uploadFolder}</option>}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-2">Collection
            <select className="select" value={uploadCollectionKey} disabled={uploading || !!collectionsError || collections.length === 0} onChange={(e) => setUploadCollectionKey(e.target.value)}>
              {collections.map((collection) => <option key={collection.key ?? collection.name} value={collection.key ?? collection.name}>{collection.name}</option>)}
              {!collections.some((collection) => (collection.key ?? collection.name) === uploadCollectionKey) && <option value={uploadCollectionKey}>{uploadCollectionKey}</option>}
            </select>
          </label>
        </div>
        <AnimatePresence initial={false}>
          {uploads.length > 0 && (
            <motion.ul initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-5 flex flex-col gap-3 overflow-hidden">
              {uploads.map((u) => (
                <motion.li key={u.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-line p-3.5">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="truncate font-medium">{u.name}</span>
                    <span className="flex-none text-xs text-ink-muted">{u.status === 'Uploading' ? `${u.size} · Saving` : u.status === 'Ready' ? `${u.size} · Ready` : <Pill tone={u.status === 'Indexed' ? 'ok' : 'warn'} dot>{u.status}</Pill>}</span>
                  </div>
                  <Progress value={u.progress} className="mt-2.5" tone={u.status === 'Failed' ? 'warn' : u.status === 'Indexed' ? 'ok' : 'brand'} />
                  {u.error && <p className="mt-2 text-xs text-warn">{u.error}</p>}
                </motion.li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn-secondary" disabled={uploading} onClick={discardUploads}>Cancel</button>
          <button type="button" className="btn-primary" disabled={!stagedFiles.length || uploading || collections.length === 0} onClick={() => void uploadFiles()}><Upload size={16} /> {uploading ? 'Uploading…' : 'Upload'}</button>
        </div>
        <p className="mt-4 text-xs text-ink-muted">Indexed text is stored privately with the document record for the upcoming document-grounded search integration.</p>
      </Modal>
    </div>
  )
}
