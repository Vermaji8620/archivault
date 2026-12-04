'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronDown, KeyRound, Link2, Loader2, Lock, Plus, RefreshCw, Rows3, Server } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Card, DataTag, Modal, PageHeader, Pill, Progress, Section, SourceIcon, cx, useToast } from '../ui'
import type { SourceId } from '../../lib/data'
import { ease, listVariants } from '../../lib/motion'

type Status = 'connected' | 'syncing' | 'disconnected' | 'connecting'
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

const INITIAL: Src[] = [
  { id: 'sharepoint', name: 'Microsoft SharePoint', api: 'Microsoft Graph API', desc: 'Engagement sites, document libraries and team folders across your Microsoft 365 tenant.', status: 'connected', last: '12 min ago', docs: 5760, progress: 100, schedule: 'Every hour', locations: ['Engagements', 'Firm Reviews', 'Legal Advisory', '+15 sites'] },
  { id: 'gdrive', name: 'Google Drive', api: 'Google Drive API', desc: 'Shared drives and research folders used by your consulting and research teams.', status: 'syncing', last: 'Syncing now', docs: 3527, progress: 38, schedule: 'Nightly', locations: ['Research', 'Proposals', 'Retrospectives'] },
  { id: 'fileserver', name: 'Network File Servers', api: 'On-premises sync agent', desc: 'Legacy archives on SMB file shares, including scanned records from earlier engagements.', status: 'disconnected', last: 'Never', docs: 0, progress: 0, schedule: 'Weekly', locations: [] },
]

function statusPill(s: Src) {
  if (s.status === 'connected') return <Pill tone="ok" dot>{s.demo ? 'Connected (demo)' : 'Connected'}</Pill>
  if (s.status === 'syncing') return <Pill tone="info" dot>Syncing</Pill>
  if (s.status === 'connecting') return <Pill tone="info" dot>Connecting</Pill>
  return <Pill tone="neutral" dot>Not connected</Pill>
}

export default function Sources() {
  const toast = useToast()
  const [sources, setSources] = useState(INITIAL)
  const [open, setOpen] = useState<SourceId | null>(null)
  const [connectOpen, setConnectOpen] = useState(false)
  const [path, setPath] = useState('\\\\fs01\\engagements')
  const [auth, setAuth] = useState('Service account')
  const timers = useRef<number[]>([])

  const patch = (id: SourceId, p: Partial<Src>) => setSources((all) => all.map((s) => (s.id === id ? { ...s, ...p } : s)))

  const runSync = (id: SourceId, from = 0) => {
    patch(id, { status: 'syncing', progress: from, last: 'Syncing now' })
    let p = from
    const tick = () => {
      p = Math.min(100, p + 4 + Math.random() * 9)
      patch(id, { progress: p })
      if (p < 100) timers.current.push(window.setTimeout(tick, 220))
      else {
        setSources((all) => all.map((s) => (s.id === id ? { ...s, status: 'connected', last: 'Just now', docs: s.docs + Math.round(20 + Math.random() * 60) } : s)))
        toast(`${INITIAL.find((s) => s.id === id)?.name} sync complete`)
      }
    }
    timers.current.push(window.setTimeout(tick, 300))
  }

  // Google Drive starts mid-sync so the page opens with live progress.
  useEffect(() => {
    runSync('gdrive', 38)
    const t = timers.current
    return () => t.forEach(clearTimeout)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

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

  const active = sources.filter((s) => s.status === 'connected' || s.status === 'syncing').length

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Data Sources"
        subtitle="Connect the places your knowledge lives. ArchiVault indexes them and keeps source metadata and permissions intact."
        actions={<button className="btn-primary" onClick={() => setConnectOpen(true)} disabled={sources[2].status !== 'disconnected'}><Plus size={16} /> Connect a source</button>}
      />

      <Section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: 'Active connectors', value: String(active), tag: 'case' as const, note: active === 2 ? 'SharePoint and Google Drive' : 'Includes a demo connection' },
          { label: 'Indexed documents', value: sources.reduce((n, s) => n + s.docs, 0).toLocaleString('en-US'), tag: 'sample' as const, note: 'Across connected sources' },
          { label: 'Document chunks', value: '500K+', tag: 'case' as const, note: 'Searchable passages' },
        ].map((k) => (
          <div key={k.label} className="card flex flex-col gap-2 p-5">
            <div className="flex items-center justify-between"><span className="label">{k.label}</span><DataTag kind={k.tag} /></div>
            <span className="text-3xl font-semibold tracking-tightest tabular-nums">{k.value}</span>
            <span className="text-[13px] text-ink-muted">{k.note}</span>
          </div>
        ))}
      </Section>

      <motion.div variants={listVariants} className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {sources.map((s) => {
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
                <div><dt className="flex items-center gap-1.5 text-xs text-ink-muted">Indexed documents <DataTag kind="sample" /></dt><dd className="mt-1 text-sm font-semibold tabular-nums">{s.docs ? s.docs.toLocaleString('en-US') : '—'}</dd></div>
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
      </motion.div>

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

      <p className="text-xs text-ink-muted">Frontend demo: connection states, syncs and document counts are simulated. No SharePoint, Google Drive or file-server APIs are called. Generic icons stand in for official product logos.</p>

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
