'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronDown, KeyRound, Link2, Loader2, Lock, Plus, RefreshCw, Rows3, Server } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Card, DataTag, Modal, PageHeader, Pill, Progress, Section, Skeleton, SourceIcon, cx, useToast } from '../ui'
import { ApiError, apiRequest } from '../../lib/api'
import type { ApiList } from '../../lib/api'
import type { SourceId } from '../../lib/data'
import { getIndexedChunkTotal } from '../../lib/document-metrics'
import type { ChunkCountDocument } from '../../lib/document-metrics'
import { ease, listVariants } from '../../lib/motion'

type Status = 'connected' | 'syncing' | 'disconnected' | 'connecting'
type AuthType = 'service-account' | 'kerberos'
const SOURCE_DISPLAY_ORDER: Record<SourceId, number> = { sharepoint: 0, gdrive: 1, fileserver: 2, upload: 3 }

interface Src {
  id: SourceId
  name: string
  api: string
  desc: string
  status: Status
  demo?: boolean
  last: string
  progress: number
  schedule: string
  locations: string[]
  path: string
  authType: AuthType
}

interface SourceRecord {
  id: SourceId
  name: string
  api?: string | null
  description?: string | null
  status?: Exclude<Status, 'connecting'> | null
  isDemo?: boolean | null
  lastSync?: string | null
  syncProgress?: number | null
  schedule?: string | null
  locations?: string[] | null
  path?: string | null
  authType?: AuthType | null
}

interface SourceMutationResponse { data: { source: SourceRecord } }
interface SourceDocument extends ChunkCountDocument { source: string }

function normalizeSource(source: SourceRecord): Src {
  return {
    id: source.id,
    name: source.name,
    api: source.api ?? 'Provider not specified',
    desc: source.description ?? '',
    status: source.status ?? 'disconnected',
    demo: source.isDemo ?? false,
    last: source.lastSync ? formatLastSync(source.lastSync) : 'Never',
    progress: source.syncProgress ?? 0,
    schedule: source.schedule ?? 'Weekly',
    locations: source.locations ?? [],
    path: source.path ?? '',
    authType: source.authType ?? 'service-account',
  }
}

function formatLastSync(value: string) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return value
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60_000))
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min${minutes === 1 ? '' : 's'} ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  return date.toLocaleDateString()
}

function statusPill(s: Src) {
  if (s.status === 'connected') return <Pill tone="ok" dot>Connected</Pill>
  if (s.status === 'syncing') return <Pill tone="info" dot>Syncing</Pill>
  if (s.status === 'connecting') return <Pill tone="info" dot>Connecting</Pill>
  return <Pill tone="neutral" dot>Not connected</Pill>
}

function SourceCardSkeleton() {
  return (
    <Card hover={false} className="flex flex-col gap-5 p-6">
      <div className="flex items-start justify-between gap-3"><div className="flex items-center gap-3.5"><Skeleton className="h-[52px] w-[52px] rounded-2xl" /><div className="flex flex-col gap-2"><Skeleton className="h-4 w-36" /><Skeleton className="h-3 w-24" /></div></div><Skeleton className="h-6 w-24 rounded-full" /></div>
      <div className="flex flex-col gap-2"><Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-4/5" /></div>
      <div className="grid grid-cols-2 gap-4 rounded-2xl border border-line-soft bg-canvas/70 p-4"><div className="flex flex-col gap-2"><Skeleton className="h-2.5 w-28" /><Skeleton className="h-3.5 w-20" /></div><div className="flex flex-col gap-2"><Skeleton className="h-2.5 w-24" /><Skeleton className="h-3.5 w-12" /></div><div className="col-span-2 flex flex-col gap-2"><div className="flex justify-between"><Skeleton className="h-2.5 w-20" /><Skeleton className="h-2.5 w-8" /></div><Skeleton className="h-2 w-full rounded-full" /></div></div>
      <div className="flex gap-3"><Skeleton className="h-11 flex-1 rounded-full" /><Skeleton className="h-11 flex-1 rounded-full" /></div>
    </Card>
  )
}

export default function Sources() {
  const toast = useToast()
  const [sources, setSources] = useState<Src[]>([])
  const [loading, setLoading] = useState(true)
  const [documentsLoading, setDocumentsLoading] = useState(true)
  const [documents, setDocuments] = useState<SourceDocument[] | null>(null)
  const [documentsError, setDocumentsError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [reload, setReload] = useState(0)
  const documentRequestId = useRef(0)
  const [open, setOpen] = useState<SourceId | null>(null)
  const [connectOpen, setConnectOpen] = useState(false)
  const [path, setPath] = useState('\\\\fs01\\engagements')
  const [auth, setAuth] = useState('Service account')
  const [busyActions, setBusyActions] = useState<Set<string>>(() => new Set())
  const busyActionsRef = useRef(new Set<string>())
  const timers = useRef(new Map<SourceId, number>())

  const markBusy = (key: string, busy: boolean) => {
    const next = new Set(busyActionsRef.current)
    if (busy) next.add(key)
    else next.delete(key)
    busyActionsRef.current = next
    setBusyActions(next)
  }

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')
    setDocumentsLoading(true)
    setDocumentsError('')
    const currentDocumentRequestId = ++documentRequestId.current
    apiRequest<ApiList<SourceRecord>>('/api/sources').then(({ data }) => {
      if (!active) return
      const loadedSources = data.map(normalizeSource)
      setSources(loadedSources)
      loadedSources
        .filter((source) => source.status === 'syncing')
        .forEach((source) => { void runSync(source.id, source.progress, { sourceName: source.name }) })
    }).catch((error: unknown) => {
      if (active) setLoadError(error instanceof ApiError ? error.message : 'Data sources could not be loaded. Check your connection and try again.')
    }).finally(() => { if (active) setLoading(false) })
    apiRequest<ApiList<SourceDocument>>('/api/documents').then(({ data }) => {
      if (!active || currentDocumentRequestId !== documentRequestId.current) return
      if (!Array.isArray(data) || data.some((document) => !document || typeof document.source !== 'string' || typeof document.status !== 'string')) {
        throw new Error('The documents response did not contain a valid data list.')
      }
      setDocuments(data)
      setDocumentsError('')
    }).catch((error: unknown) => {
      if (active && currentDocumentRequestId === documentRequestId.current) {
        setDocuments(null)
        setDocumentsError(error instanceof ApiError || error instanceof Error ? error.message : 'Document data could not be loaded.')
      }
    }).finally(() => {
      if (active && currentDocumentRequestId === documentRequestId.current) setDocumentsLoading(false)
    })
    return () => { active = false }
  }, [reload])

  const patch = (id: SourceId, p: Partial<Src>) => setSources((all) => all.map((s) => (s.id === id ? { ...s, ...p } : s)))

  const runSync = async (
    id: SourceId,
    from = 0,
    options: { sourceName?: string } = {},
  ) => {
    const busyKey = `sync:${id}`
    if (busyActionsRef.current.has(busyKey)) return
    markBusy(busyKey, true)
    try {
      const result = await apiRequest<SourceMutationResponse>(`/api/sources/${encodeURIComponent(id)}/sync`, { method: 'POST' })
      const saved = normalizeSource(result.data.source)
      patch(id, { ...saved, last: 'Syncing now' })
      let progress = Math.max(from, saved.progress)

      const tick = async () => {
        try {
          progress = Math.min(100, progress + 25)
          const update = await apiRequest<SourceMutationResponse>(`/api/sources/${encodeURIComponent(id)}/sync-progress`, {
            method: 'PATCH',
            body: JSON.stringify({ progress }),
          })
          const updated = normalizeSource(update.data.source)
          patch(id, { ...updated, last: updated.last === 'Never' ? 'Syncing now' : updated.last })
          if (progress < 100) {
            timers.current.set(id, window.setTimeout(() => { void tick() }, 300))
          } else {
            timers.current.delete(id)
            markBusy(busyKey, false)
            toast(`${options.sourceName ?? sources.find((source) => source.id === id)?.name ?? 'Source'} sync complete. No documents were added.`)
          }
        } catch (error) {
          timers.current.delete(id)
          markBusy(busyKey, false)
          if (!(error instanceof ApiError && error.status === 409)) {
            toast(error instanceof ApiError ? error.message : 'Sync progress could not be saved.')
          }
          setReload((value) => value + 1)
        }
      }

      timers.current.set(id, window.setTimeout(() => { void tick() }, 300))
    } catch (error) {
      markBusy(busyKey, false)
      toast(error instanceof ApiError ? error.message : 'Sync could not be started.')
    }
  }

  useEffect(() => () => timers.current.forEach((timer) => clearTimeout(timer)), [])

  const connectSource = async (id: SourceId, config: { path?: string; authType?: AuthType } = {}) => {
    const busyKey = `connect:${id}`
    if (busyActionsRef.current.has(busyKey)) return
    markBusy(busyKey, true)
    try {
      const result = await apiRequest<SourceMutationResponse>(`/api/sources/${encodeURIComponent(id)}/connect`, {
        method: 'POST',
        body: JSON.stringify(config),
      })
      const saved = normalizeSource(result.data.source)
      patch(id, saved)
      setConnectOpen(false)
      toast(`${saved.name} connected.`)
      void runSync(id, saved.progress, { sourceName: saved.name })
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'The connection could not be saved.')
    } finally {
      markBusy(busyKey, false)
    }
  }

  const connectFileServer = () => {
    void connectSource('fileserver', {
      path,
      authType: auth === 'Kerberos' ? 'kerberos' : 'service-account',
    })
  }

  const openFileServerConnect = () => {
    const source = sources.find((item) => item.id === 'fileserver')
    setPath(source?.path || '\\\\fs01\\engagements')
    setAuth(source?.authType === 'kerberos' ? 'Kerberos' : 'Service account')
    setConnectOpen(true)
  }

  const disconnect = async (source: Src) => {
    const busyKey = `disconnect:${source.id}`
    if (busyActionsRef.current.has(busyKey)) return
    const timer = timers.current.get(source.id)
    if (timer !== undefined) clearTimeout(timer)
    timers.current.delete(source.id)
    markBusy(busyKey, true)
    try {
      const result = await apiRequest<SourceMutationResponse>(`/api/sources/${encodeURIComponent(source.id)}/disconnect`, { method: 'POST' })
      patch(source.id, normalizeSource(result.data.source))
      setOpen(null)
      toast(`${source.name} disconnected.`)
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'The disconnection could not be saved.')
      setReload((value) => value + 1)
    } finally {
      markBusy(busyKey, false)
    }
  }

  const changeSchedule = async (source: Src, schedule: string) => {
    const busyKey = `schedule:${source.id}`
    if (busyActionsRef.current.has(busyKey)) return
    markBusy(busyKey, true)
    try {
      const result = await apiRequest<SourceMutationResponse>(`/api/sources/${encodeURIComponent(source.id)}/schedule`, {
        method: 'PATCH',
        body: JSON.stringify({ schedule }),
      })
      patch(source.id, normalizeSource(result.data.source))
      toast('Sync schedule saved.')
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'The sync schedule could not be saved.')
    } finally {
      markBusy(busyKey, false)
    }
  }

  const orderedSources = [...sources].sort((a, b) => SOURCE_DISPLAY_ORDER[a.id] - SOURCE_DISPLAY_ORDER[b.id])
  const activeSources = orderedSources.filter((s) => s.status === 'connected' || s.status === 'syncing')
  const active = activeSources.length
  const indexedDocumentCount = documents === null
    ? null
    : documents.filter((document) => document.status === 'Indexed').length
  const indexedDocumentCountsBySource = documents?.reduce((counts, document) => {
    if (document.status === 'Indexed') counts.set(document.source, (counts.get(document.source) ?? 0) + 1)
    return counts
  }, new Map<string, number>()) ?? null
  const indexedChunkTotal = documents === null ? null : getIndexedChunkTotal(documents)
  const canConnectFileServer = sources.some((s) => s.id === 'fileserver' && s.status === 'disconnected')

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Data Sources"
        subtitle="Connect the places your knowledge lives. ArchiVault indexes them and keeps source metadata and permissions intact."
        actions={<button className="btn-primary" onClick={openFileServerConnect} disabled={loading || !canConnectFileServer || busyActions.has('connect:fileserver')}><Plus size={16} /> Connect a source</button>}
      />

      <Section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: 'Active connectors', value: String(active), tag: 'case' as const, note: active ? activeSources.map((source) => source.id === 'sharepoint' ? 'SharePoint' : source.name).join(' and ') : 'No active connections' },
          { label: 'Indexed documents', value: indexedDocumentCount?.toLocaleString('en-US') ?? 'Unavailable', loading: documentsLoading, unavailable: documentsError !== '' || indexedDocumentCount === null, unavailableNote: documentsError ? `Document count unavailable: ${documentsError}` : 'Document count unavailable', note: 'Across connected sources' },
          { label: 'Document chunks', value: indexedChunkTotal?.toLocaleString('en-US') ?? 'Unavailable', loading: documentsLoading, unavailable: documentsError !== '' || indexedChunkTotal === null, tag: 'case' as const, note: 'Searchable passages' },
        ].map((k) => (
            <div key={k.label} className="card flex flex-col gap-2 p-5">
            <div className="flex items-center justify-between"><span className="label">{k.label}</span>{k.tag && <DataTag kind={k.tag} />}</div>
            {loading || ('loading' in k && k.loading) ? <Skeleton className="h-9 w-28" /> : <span className="text-3xl font-semibold tracking-tightest tabular-nums">{loadError ? '—' : ('unavailable' in k && k.unavailable ? 'Unavailable' : k.value)}</span>}
            {loading || ('loading' in k && k.loading) ? <Skeleton className="h-3 w-4/5" /> : <span className="text-[13px] text-ink-muted">{loadError ? 'Source data unavailable' : ('unavailable' in k && k.unavailable ? ('unavailableNote' in k && k.unavailableNote ? k.unavailableNote : 'Chunk totals unavailable') : k.note)}</span>}
          </div>
        ))}
      </Section>

      {loadError ? (
        <div role="alert"><Card hover={false} className="p-6 text-center"><p className="font-semibold">Data sources unavailable</p><p className="mt-2 text-sm text-ink-muted">{loadError}</p><button className="btn-secondary mt-4" onClick={() => setReload((n) => n + 1)}>Try again</button></Card></div>
      ) : loading ? (
        <div role="status" aria-label="Loading data sources" className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 2xl:grid-cols-3"><span className="sr-only">Loading data sources</span>{[0, 1, 2].map((item) => <SourceCardSkeleton key={item} />)}</div>
      ) : sources.length === 0 ? (
        <Card hover={false} className="p-8 text-center"><p className="font-semibold">No data sources found</p><p className="mt-2 text-sm text-ink-muted">Connectors will appear here when they are added to the workspace.</p></Card>
      ) : <motion.div variants={listVariants} className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {orderedSources.map((s) => {
          const live = s.status === 'connected' || s.status === 'syncing'
          const expanded = open === s.id
          return (
            <Card key={s.id} as="article" className="flex flex-col gap-5 p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3.5">
                  <SourceIcon id={s.id} size={52} />
                  <div>
                    <h2 className="text-[17px] font-semibold">{s.name}</h2>
                    <p className="mt-0.5 text-[13px] text-ink-muted">via {s.api}</p>
                  </div>
                </div>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span key={s.status} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}>{statusPill(s)}</motion.span>
                </AnimatePresence>
              </div>
              <p className="text-sm leading-relaxed text-ink-3">{s.desc}</p>

              <dl className="grid grid-cols-2 gap-4 rounded-2xl border border-line-soft bg-canvas/70 p-4">
                <div><dt className="text-xs text-ink-muted">Last synchronization</dt><dd className="mt-1 text-sm font-semibold">{s.last}</dd></div>
                <div><dt className="text-xs text-ink-muted">Indexed documents</dt><dd className="mt-1 text-sm font-semibold tabular-nums">{indexedDocumentCountsBySource === null ? '—' : (indexedDocumentCountsBySource.get(s.id) ?? 0).toLocaleString('en-US')}</dd></div>
                <div className="col-span-2">
                  <dt className="flex justify-between text-xs text-ink-muted"><span>Sync progress</span><span className="tabular-nums">{live ? Math.round(s.progress) + '%' : '—'}</span></dt>
                  <dd className="mt-2"><Progress value={live ? s.progress : 0} tone={s.status === 'connected' ? 'ok' : 'brand'} /></dd>
                </div>
              </dl>

              <div className="flex flex-wrap gap-3">
                {live ? (
                  <>
                    <motion.button whileTap={{ scale: 0.97 }} className="btn-primary flex-1" onClick={() => setOpen(expanded ? null : s.id)} aria-expanded={expanded}>
                      Manage <motion.span animate={{ rotate: expanded ? 180 : 0 }}><ChevronDown size={16} /></motion.span>
                    </motion.button>
                    <motion.button whileTap={{ scale: 0.97 }} className="btn-secondary flex-1" onClick={() => { void runSync(s.id, 0, { sourceName: s.name }) }} disabled={s.status === 'syncing' || busyActions.has(`sync:${s.id}`)}>
                      <RefreshCw size={16} className={cx((s.status === 'syncing' || busyActions.has(`sync:${s.id}`)) && 'animate-spin')} /> {s.status === 'syncing' ? 'Syncing…' : 'Sync now'}
                    </motion.button>
                  </>
                ) : s.status === 'connecting' ? (
                  <button className="btn-primary flex-1" disabled><Loader2 size={16} className="animate-spin" /> Connecting…</button>
                ) : (
                  <motion.button whileTap={{ scale: 0.97 }} className="btn-primary flex-1" disabled={busyActions.has(`connect:${s.id}`)} onClick={() => s.id === 'fileserver' ? openFileServerConnect() : void connectSource(s.id)}><Link2 size={16} /> {busyActions.has(`connect:${s.id}`) ? 'Connecting…' : 'Connect'}</motion.button>
                )}
              </div>

              <AnimatePresence initial={false}>
                {expanded && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease }} className="overflow-hidden">
                    <div className="flex flex-col gap-4 border-t border-line-soft pt-5">
                      <label className="flex items-center justify-between gap-4 text-sm font-medium">
                        Sync schedule
                        <select className="select !w-auto" value={s.schedule} disabled={busyActions.has(`schedule:${s.id}`)} onChange={(e) => { void changeSchedule(s, e.target.value) }}>
                          {['Every hour', 'Nightly', 'Weekly'].map((o) => <option key={o}>{o}</option>)}
                        </select>
                      </label>
                      <div>
                        <p className="label mb-2">Included locations</p>
                        <div className="flex flex-wrap gap-1.5">{s.locations.map((l) => <Pill key={l} tone="brand" className="!font-medium">{l}</Pill>)}</div>
                      </div>
                      <button className="btn-ghost self-start !px-3 text-warn hover:!bg-warn-50 hover:!text-warn" disabled={busyActions.has(`disconnect:${s.id}`)} onClick={() => { void disconnect(s) }}>{busyActions.has(`disconnect:${s.id}`) ? 'Disconnecting…' : 'Disconnect'}</button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </Card>
          )
        })}
      </motion.div>}

      <Section className="card grid grid-cols-1 gap-5 p-6 md:grid-cols-3">
        {[
          { icon: Lock, title: 'Source permissions respected', body: 'Answers only cite documents the person asking can already open.' },
          { icon: Rows3, title: 'Metadata preserved', body: 'Author, client matter, dates and folder paths travel with every chunk.' },
          { icon: RefreshCw, title: 'Incremental sync', body: 'After the first crawl, only new and changed files are re-processed.' },
        ].map((f) => (
          <div key={f.title} className="flex gap-3">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-brand-50 text-brand"><f.icon size={18} /></span>
            <div><p className="text-sm font-semibold">{f.title}</p><p className="mt-1 text-[13px] leading-relaxed text-ink-muted">{f.body}</p></div>
          </div>
        ))}
      </Section>

      <p className="text-xs text-ink-muted">Source details and schedules are saved in this workspace. No provider APIs are called. Syncs do not add documents.</p>

      <Modal open={connectOpen} onClose={() => setConnectOpen(false)} title="Connect Network File Servers">
        <div className="flex items-center gap-3 rounded-2xl bg-canvas p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface text-ink-2 shadow-card"><Server size={18} /></span>
          <p className="text-[13px] leading-relaxed text-ink-3">The on-premises sync agent reads SMB shares from inside your network and sends extracted text to ArchiVault.</p>
        </div>
        <div className="mt-5 flex flex-col gap-4">
          <div>
            <label htmlFor="fs-path" className="label mb-1.5 block">Share path</label>
            <input id="fs-path" className="input" value={path} onChange={(e) => setPath(e.target.value)} />
          </div>
          <div>
            <label htmlFor="fs-auth" className="label mb-1.5 block">Authentication</label>
            <select id="fs-auth" className="select" value={auth} onChange={(e) => setAuth(e.target.value)}>
              <option>Service account</option>
              <option>Kerberos</option>
            </select>
          </div>
          <p className="flex items-center gap-2 text-xs text-ink-muted"><KeyRound size={14} /> The path and authentication type are saved as settings. Nothing is sent and no credentials are requested.</p>
          <div className="mt-1 flex gap-3">
            <button className="btn-secondary flex-1" onClick={() => setConnectOpen(false)}>Cancel</button>
            <motion.button whileTap={{ scale: 0.97 }} className="btn-primary flex-1" onClick={connectFileServer} disabled={!path.trim() || busyActions.has('connect:fileserver')}><Check size={16} /> Test & connect</motion.button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
