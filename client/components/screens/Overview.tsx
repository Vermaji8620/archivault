'use client'

import Link from 'next/link'
import { motion } from 'framer-motion'
import { ArrowRight, Database, FileStack, Layers, Sparkles, Target, Upload } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { AreaTrend, BarTrend, Donut, Legend, Swatch } from '../charts'
import { Card, CardHeader, CountUp, DataTag, PageHeader, Pill, Progress, Section, Segmented } from '../ui'
import { ANSWERS, INGESTION, QUERIES, STATUS_BREAKDOWN, USER } from '../../lib/data'
import type { Range } from '../../lib/data'
import type { ChartTone } from '../../lib/theme'
import { listVariants } from '../../lib/motion'
import { ApiError, apiRequest } from '../../lib/api'
import type { ApiList } from '../../lib/api'

interface DashboardSummary { totalDocumentsIndexed: number; documentsAddedThisMonth: number; documentChunksProcessed: string; connectedDataSources: number; queryAccuracy: number }
interface DashboardSource { id: string; name: string; status: string; documentCount?: number }
const SOURCE_TONES: Record<string, ChartTone> = { sharepoint: 'brand', gdrive: 'soft', fileserver: 'softer' }
const SOURCE_DISPLAY_ORDER: Record<string, number> = { sharepoint: 0, gdrive: 1, fileserver: 2 }

function sourceDisplayName(source: DashboardSource) {
  return source.id === 'sharepoint' ? 'SharePoint' : source.name
}

function isDashboardSummary(value: unknown): value is DashboardSummary {
  if (!value || typeof value !== 'object') return false
  const summary = value as Partial<DashboardSummary>
  return Number.isFinite(summary.totalDocumentsIndexed)
    && Number.isFinite(summary.documentsAddedThisMonth)
    && typeof summary.documentChunksProcessed === 'string'
    && summary.documentChunksProcessed.trim().length > 0
    && Number.isFinite(summary.connectedDataSources)
    && Number.isFinite(summary.queryAccuracy)
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

function Kpi({ icon, label, value, tag, children }: { icon: ReactNode; label: string; value: string; tag?: 'case'; children?: ReactNode }) {
  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand">{icon}</span>
        {tag && <DataTag kind={tag} />}
      </div>
      <p className="label">{label}</p>
      <CountUp value={value} className="text-[34px] font-semibold leading-none tracking-tightest" />
      <div className="text-[13px] text-ink-muted">{children}</div>
    </Card>
  )
}

function IllustrativeTag() {
  return <Pill tone="neutral" className="!px-2 !py-0.5 !text-[11px]">Illustrative</Pill>
}

const RANGES: { value: Range; label: string }[] = [
  { value: '7D', label: '7D' },
  { value: '30D', label: '30D' },
  { value: '90D', label: '90D' },
]

export default function Overview({ onAsk }: { onAsk: (q: string) => void }) {
  const [range, setRange] = useState<Range>('30D')
  const [q, setQ] = useState('')
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [sources, setSources] = useState<DashboardSource[]>([])
  const [summaryError, setSummaryError] = useState('')
  const [sourcesError, setSourcesError] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reload, setReload] = useState(0)
  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')
    Promise.allSettled([
      apiRequest<ApiList<DashboardSummary>>('/api/dashboard-summary'),
      apiRequest<ApiList<DashboardSource>>('/api/sources'),
    ]).then(([summaryResult, sourceResult]) => {
      if (!active) return
      const errors: string[] = []
      if (summaryResult.status === 'fulfilled') {
        const record = summaryResult.value.data?.[0]
        if (isDashboardSummary(record)) {
          setSummary(record)
          setSummaryError('')
        } else {
          const message = 'Dashboard metrics are unavailable because no complete summary record was returned.'
          setSummary(null)
          setSummaryError(message)
          errors.push(message)
        }
      } else {
        const message = summaryResult.reason instanceof ApiError ? summaryResult.reason.message : 'Dashboard metrics could not be loaded.'
        setSummary(null)
        setSummaryError(message)
        errors.push(message)
      }
      if (sourceResult.status === 'fulfilled') {
        setSources(sourceResult.value.data)
        setSourcesError('')
      } else {
        const message = sourceResult.reason instanceof ApiError ? sourceResult.reason.message : 'Data source details could not be loaded.'
        setSources([])
        setSourcesError(message)
        errors.push(message)
      }
      setLoadError(errors.join(' '))
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [reload])
  const total = STATUS_BREAKDOWN.reduce((s, d) => s + d.value, 0)
  const orderedSources = [...sources].sort((a, b) => SOURCE_DISPLAY_ORDER[a.id] - SOURCE_DISPLAY_ORDER[b.id])
  const connectedSources = orderedSources.filter((source) => source.status === 'connected' || source.status === 'syncing')
  const sourceDocumentTotal = orderedSources.reduce((sum, source) => sum + (source.documentCount ?? 0), 0)
  const sourceDistribution = orderedSources
    .filter((source) => (source.documentCount ?? 0) > 0)
    .map((source) => ({
      name: sourceDisplayName(source),
      value: Math.round(((source.documentCount ?? 0) / (sourceDocumentTotal || 1)) * 100),
      tone: SOURCE_TONES[source.id] ?? 'warn',
    }))
  const ask = (e: FormEvent) => {
    e.preventDefault()
    if (q.trim()) onAsk(q.trim())
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={<Pill tone="brand" dot className="mb-4 border border-brand-100 bg-surface">Pilot workspace· charts are illustrative</Pill>}
        title={`${greeting()}, ${USER.first}`}
        subtitle={<>Welcome back to ArchiVault. Here's a quick overview of your organization's knowledge activity.</>}
        actions={
          <>
            <Link href="/documents" className="btn-secondary"><Upload size={16} /> Upload documents</Link>
            <Link href="/search" className="btn-primary"><Sparkles size={16} /> Ask ArchiVault</Link>
          </>
        }
      />

      <Section>
        <form onSubmit={ask} className="flex items-center gap-2 rounded-full border border-brand-100 bg-surface p-2 pl-5 shadow-glow">
          <Sparkles size={18} className="flex-none text-brand" aria-hidden />
          <label htmlFor="ov-ask" className="sr-only">Ask a question</label>
          <input id="ov-ask" value={q} onChange={(e) => setQ(e.target.value)} placeholder={ANSWERS[0].q} className="min-h-[44px] min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ink-muted/80 sm:text-[15px]" />
          <motion.button whileTap={{ scale: 0.97 }} className="btn-primary flex-none" aria-label="Ask">
            <span className="hidden sm:inline">Ask</span> <ArrowRight size={16} />
          </motion.button>
        </form>
      </Section>

      {loadError && <div className="rounded-2xl border border-warn/30 bg-warn-50 p-4 text-sm text-ink-2" role="alert"><p>{loadError}</p><button className="mt-2 font-semibold text-brand-600 hover:underline" onClick={() => setReload((n) => n + 1)}>Try again</button></div>}

      <motion.section variants={listVariants} aria-label="Key metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={<FileStack size={18} />} label="Total Documents Indexed" value={loading ? '—' : summaryError ? 'Unavailable' : (summary?.totalDocumentsIndexed ?? 0).toLocaleString('en-US')}>
          {loading ? 'Loading workspace metrics…' : summaryError ? 'Dashboard metrics unavailable' : <><span className="font-semibold text-ok">+{(summary?.documentsAddedThisMonth ?? 0).toLocaleString('en-US')}</span> this month </>}
        </Kpi>
        <Kpi icon={<Layers size={18} />} label="Document Chunks Processed" value={loading ? '—' : summaryError ? 'Unavailable' : (summary?.documentChunksProcessed ?? '0')} tag="case">
          {summaryError ? 'Dashboard metrics unavailable' : 'Searchable passages with source metadata'}
        </Kpi>
        <Kpi icon={<Database size={18} />} label="Connected Data Sources" value={loading ? '—' : sourcesError ? 'Unavailable' : String(connectedSources.length)} tag="case">
          <span className="flex flex-wrap gap-1.5">
            {connectedSources.map((source) => <Pill key={source.id} tone="brand" className="!py-0.5 !font-medium">{sourceDisplayName(source)}</Pill>)}
          </span>
        </Kpi>
        <Kpi icon={<Target size={18} />} label="AI Query Accuracy" value={loading ? '—' : summaryError ? 'Unavailable' : `${summary?.queryAccuracy ?? 0}%`} tag="case">
          {loading ? <span>Loading accuracy…</span> : summaryError || !summary ? <span>Accuracy indicator unavailable</span> : <Progress value={summary.queryAccuracy} className="mt-1" />}
        </Kpi>
      </motion.section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="flex flex-col gap-5 p-6 xl:col-span-2">
          <CardHeader
            title="Document ingestion activity"
            subtitle={<span className="flex items-center gap-2">Documents ingested per period <IllustrativeTag /></span>}
            right={<Segmented label="Time range" options={RANGES} value={range} onChange={setRange} size="sm" />}
          />
          <BarTrend key={range} data={INGESTION[range]} dataKey="docs" name="Documents" height={260} />
        </Card>
        <Card className="flex flex-col gap-5 p-6">
          <CardHeader title="Source distribution" subtitle="Share of indexed chunks · from the database" />
          <Donut data={sourceDistribution} center={loading || sourcesError ? '—' : String(connectedSources.length)} centerSub="active sources" height={190} />
          {sourceDistribution.length > 0 && sourceDocumentTotal > 0 ? (
            <Legend items={sourceDistribution.map((source) => ({ name: source.name, value: `${source.value}%`, tone: source.tone }))} />
          ) : loading ? (
            <p className="text-center text-sm text-ink-muted">Loading source counts…</p>
          ) : sourcesError ? (
            <p className="text-center text-sm text-ink-muted">Source distribution unavailable.</p>
          ) : (
            <p className="text-center text-sm text-ink-muted">No indexed documents by source yet.</p>
          )}
          <Link href="/sources" className="mt-auto inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:underline">
            Network file servers are ready to connect <ArrowRight size={14} />
          </Link>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card className="flex flex-col gap-4 p-6">
          <CardHeader title="Knowledge indexing trends" subtitle={<span className="flex items-center gap-2">Thousand chunks indexed · {range} <IllustrativeTag /></span>} />
          <AreaTrend key={'c' + range} data={INGESTION[range]} dataKey="chunks" name="K chunks" height={200} />
        </Card>
        <Card className="flex flex-col gap-4 p-6">
          <CardHeader title="AI query activity" subtitle={<span className="flex items-center gap-2">Questions asked · {range} <IllustrativeTag /></span>} />
          <AreaTrend key={'q' + range} data={QUERIES[range]} dataKey="queries" name="Queries" height={200} />
        </Card>
        <Card className="flex flex-col gap-4 p-6 lg:col-span-2 xl:col-span-1">
          <CardHeader title="Document processing status" subtitle={<span className="flex items-center gap-2">Across all sources <IllustrativeTag /></span>} right={<Link href="/documents" className="text-[13px] font-medium text-brand-600 hover:underline">View all</Link>} />
          <motion.ul variants={listVariants} className="flex flex-col gap-4">
            {STATUS_BREAKDOWN.map((s) => (
              <li key={s.name} className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-ink-2"><Swatch tone={s.tone} />{s.name}</span>
                  <span className="font-semibold tabular-nums">{s.value.toLocaleString('en-US')}</span>
                </div>
                <Progress value={(s.value / total) * 100} tone={s.name === 'Failed' ? 'warn' : 'brand'} />
              </li>
            ))}
          </motion.ul>
        </Card>
      </div>

      <Section>
        <p className="text-xs leading-relaxed text-ink-muted">
          The document total and monthly additions are source-level aggregates from the dashboard summary; Documents lists the individual records available in this workspace. Case study values are shown for chunks and accuracy. Trend charts and status breakdowns are illustrative data, not live analytics.
        </p>
      </Section>
    </div>
  )
}
