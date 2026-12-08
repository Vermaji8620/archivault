'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronDown, KeyRound, Link2, Loader2, Lock, Plus, RefreshCw, Rows3, Server } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Card, DataTag, Modal, PageHeader, Pill, Progress, Section, SourceIcon, cx, useToast } from '../ui'
import { ApiError, apiRequest } from '../../lib/api'
import type { ApiList } from '../../lib/api'
import type { SourceId } from '../../lib/data'
import { ease, listVariants } from '../../lib/motion'

type Status = 'connected' | 'syncing' | 'disconnected' | 'connecting'
const SOURCE_DISPLAY_ORDER: Record<SourceId, number> = { sharepoint: 0, gdrive: 1, fileserver: 2, upload: 3 }

interface Src {
  id: SourceId
  name: string
  api: string
  desc: string
  status: Status
  demo?: boolean
  last: string
  docs: number
  progress: number
  schedule: string
  locations: string[]
}

interface SourceRecord {
  id: SourceId
  name: string
  api?: string | null
  description?: string | null
  status?: Exclude<Status, 'connecting'> | null
  isDemo?: boolean | null
  lastSync?: string | null
  documentCount?: number | null
  syncProgress?: number | null
  schedule?: string | null
  locations?: string[] | null
}

function statusPill(s: Src) {
  if (s.status === 'connected') return <Pill tone="ok" dot>{s.demo ? 'Connected (demo)' : 'Connected'}</Pill>
  if (s.status === 'syncing') return <Pill tone="info" dot>Syncing</Pill>
  if (s.status === 'connecting') return <Pill tone="info" dot>Connecting</Pill>
  return <Pill tone="neutral" dot>Not connected</Pill>
}

export default function Sources() {
  const toast = useToast()
  const [sources, setSources] = useState<Src[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reload, setReload] = useState(0)
  const [open, setOpen] = useState<SourceId | null>(null)
  const [connectOpen, setConnectOpen] = useState(false)
  const [path, setPath] = useState('\\\\fs01\\engagements')
  const [auth, setAuth] = useState('Service account')
  const timers = useRef<number[]>([])

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')
    apiRequest<ApiList<SourceRecord>>('/api/sources').then(({ data }) => {
      if (!active) return
      const loadedSources = data.map((source) => ({
        id: source.id,
        name: source.name,
        api: source.api ?? 'Provider not specified',
        desc: source.description ?? '',
        status: source.status ?? 'disconnected',
        demo: source.isDemo ?? false,
        last: source.lastSync || 'Never',
        docs: source.documentCount ?? 0,
        progress: source.syncProgress ?? 0,
        schedule: source.schedule ?? 'Weekly',
        locations: source.locations ?? [],
      }))
      setSources(loadedSources)
      loadedSources
        .filter((source) => source.status === 'syncing')
        .forEach((source) => runSync(source.id, source.progress, {
          addDiscoveredDocuments: false,
          sourceName: source.name,
        }))
    }).catch((error: unknown) => {
      if (active) setLoadError(error instanceof ApiError ? error.message : 'Data sources could not be loaded. Check your connection and try again.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [reload])

  const patch = (id: SourceId, p: Partial<Src>) => setSources((all) => all.map((s) => (s.id === id ? { ...s, ...p } : s)))

  const runSync = (
    id: SourceId,
    from = 0,
    options: { addDiscoveredDocuments?: boolean; sourceName?: string } = {},
  ) => {
    patch(id, { status: 'syncing', progress: from, last: 'Syncing now' })
    let p = from
    const tick = () => {
      p = Math.min(100, p + 4 + Math.random() * 9)
      patch(id, { progress: p })
      if (p < 100) timers.current.push(window.setTimeout(tick, 220))
      else {
        setSources((all) => all.map((s) => (s.id === id ? {
          ...s,
          status: 'connected',
          progress: 100,
          last: 'Just now',
          docs: options.addDiscoveredDocuments === false ? s.docs : s.docs + Math.round(20 + Math.random() * 60),
        } : s)))
        toast(`${options.sourceName ?? sources.find((s) => s.id === id)?.name ?? 'Source'} sync complete (demo)`)
      }
    }
    timers.current.push(window.setTimeout(tick, 300))
  }

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const connect = () => {
    setConnectOpen(false)
    patch('fileserver', { status: 'connecting', locations: [path] })
    timers.current.push(
      window.setTimeout(() => {
        patch('fileserver', { demo: true, docs: 0 })
        runSync('fileserver', 0)
      }, 1400),
    )
  }

  const disconnect = (s: Src) => {
    patch(s.id, { status: 'disconnected', progress: 0, last: 'Disconnected', demo: false, docs: s.id === 'fileserver' ? 0 : s.docs })
    setOpen(null)
    toast(`${s.name} disconnected (demo)`)
  }

  const orderedSources = [...sources].sort((a, b) => SOURCE_DISPLAY_ORDER[a.id] - SOURCE_DISPLAY_ORDER[b.id])
  const activeSources = orderedSources.filter((s) => s.status === 'connected' || s.status === 'syncing')
  const active = activeSources.length
  const canConnectFileServer = sources.some((s) => s.id === 'fileserver' && s.status === 'disconnected')

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Data Sources"
        subtitle="Connect the places your knowledge lives. ArchiVault indexes them and keeps source metadata and permissions intact."
        actions={<button className="btn-primary" onClick={() => setConnectOpen(true)} disabled={loading || !canConnectFileServer}><Plus size={16} /> Connect a source</button>}
      />

      <Section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: 'Active connectors', value: String(active), tag: 'case' as const, note: active ? activeSources.map((source) => source.id === 'sharepoint' ? 'SharePoint' : source.name).join(' and ') : 'No active connections' },
          { label: 'Indexed documents', value: sources.reduce((n, s) => n + s.docs, 0).toLocaleString('en-US'), note: 'Across connected sources' },
          { label: 'Document chunks', value: '500K+', tag: 'case' as const, note: 'Searchable passages' },
        ].map((k) => (
            <div key={k.label} className="card flex flex-col gap-2 p-5">
            <div className="flex items-center justify-between"><span className="label">{k.label}</span>{k.tag && <DataTag kind={k.tag} />}</div>
            <span className="text-3xl font-semibold tracking-tightest tabular-nums">{loading || loadError ? '—' : k.value}</span>
            <span className="text-[13px] text-ink-muted">{loading ? 'Loading source data…' : loadError ? 'Source data unavailable' : k.note}</span>
          </div>
        ))}
      </Section>

      {loadError ? (
        <div role="alert"><Card hover={false} className="p-6 text-center"><p className="font-semibold">Data sources unavailable</p><p className="mt-2 text-sm text-ink-muted">{loadError}</p><button className="btn-secondary mt-4" onClick={() => setReload((n) => n + 1)}>Try again</button></Card></div>
      ) : loading ? (
        <div role="status"><Card hover={false} className="p-8 text-center text-sm text-ink-muted">Loading data sources…</Card></div>
      ) : sources.length === 0 ? (
        <Card hover={false} className="p-8 text-center"><p className="font-semibold">No data sources found</p><p className="mt-2 text-sm text-ink-muted">Connectors will appear here when they are added to the workspace.</p></Card>
      ) : <motion.div variants={listVariants} className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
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
                <div><dt className="text-xs text-ink-muted">Indexed documents</dt><dd className="mt-1 text-sm font-semibold tabular-nums">{s.docs.toLocaleString('en-US')}</dd></div>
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
                    <motion.button whileTap={{ scale: 0.97 }} className="btn-secondary flex-1" onClick={() => runSync(s.id)} disabled={s.status === 'syncing'}>
                      <RefreshCw size={16} className={cx(s.status === 'syncing' && 'animate-spin')} /> {s.status === 'syncing' ? 'Syncing…' : 'Sync now'}
                    </motion.button>
                  </>
                ) : s.status === 'connecting' ? (
                  <button className="btn-primary flex-1" disabled><Loader2 size={16} className="animate-spin" /> Connecting…</button>
                ) : (
                  <motion.button whileTap={{ scale: 0.97 }} className="btn-primary flex-1" onClick={() => setConnectOpen(true)}><Link2 size={16} /> Connect</motion.button>
                )}
              </div>

              <AnimatePresence initial={false}>
                {expanded && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease }} className="overflow-hidden">
                    <div className="flex flex-col gap-4 border-t border-line-soft pt-5">
                      <label className="flex items-center justify-between gap-4 text-sm font-medium">
                        Sync schedule
                        <select className="select !w-auto" value={s.schedule} onChange={(e) => { patch(s.id, { schedule: e.target.value }); toast('Schedule updated') }}>
                          {['Every hour', 'Nightly', 'Weekly'].map((o) => <option key={o}>{o}</option>)}
                        </select>
                      </label>
                      <div>
                        <p className="label mb-2">Included locations</p>
                        <div className="flex flex-wrap gap-1.5">{s.locations.map((l) => <Pill key={l} tone="brand" className="!font-medium">{l}</Pill>)}</div>
                      </div>
                      <button className="btn-ghost self-start !px-3 text-warn hover:!bg-warn-50 hover:!text-warn" onClick={() => disconnect(s)}>Disconnect</button>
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

      <p className="text-xs text-ink-muted">Source details are loaded from the workspace database. Connect, disconnect and sync actions are simulated; no SharePoint, Google Drive or file-server APIs are called.</p>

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
          <p className="flex items-center gap-2 text-xs text-ink-muted"><KeyRound size={14} /> Demo only: nothing is sent and no credentials are requested.</p>
          <div className="mt-1 flex gap-3">
            <button className="btn-secondary flex-1" onClick={() => setConnectOpen(false)}>Cancel</button>
            <motion.button whileTap={{ scale: 0.97 }} className="btn-primary flex-1" onClick={connect} disabled={!path.trim()}><Check size={16} /> Test & connect</motion.button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
