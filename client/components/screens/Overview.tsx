'use client'

import Link from 'next/link'
import { motion } from 'framer-motion'
import { ArrowRight, Database, FileStack, Layers, Sparkles, Target, Upload } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { AreaTrend, BarTrend, ChartSkeleton, Donut, DonutSkeleton, Legend, Swatch } from '../charts'
import { Card, CardHeader, CountUp, DataTag, PageHeader, Pill, Progress, Section, Segmented, Skeleton } from '../ui'
import { ANSWERS, SOURCE_LABEL, USER } from '../../lib/data'
import type { Range, SourceId } from '../../lib/data'
import type { ChartTone } from '../../lib/theme'
import { listVariants } from '../../lib/motion'
import { ApiError, apiRequest } from '../../lib/api'
import type { ApiList } from '../../lib/api'
import { getIndexedChunkTotal } from '../../lib/document-metrics'

interface OverviewDocument { id: string; source: string; status: string; indexed?: string | null; chunks?: number | null }
interface DashboardSource { id: string; name: string; status: string }
interface CaseStudy { facts?: { accuracy?: number } }
interface QueryActivityPoint extends Record<string, string | number> { label: string; queries: number }
interface AnalyticsQueryActivityResponse {
  data: {
    queryActivity: QueryActivityPoint[]
    availability: { queryActivity: boolean }
  }
}
const SOURCE_TONES: Record<string, ChartTone> = { sharepoint: 'brand', gdrive: 'soft', fileserver: 'softer' }
const SOURCE_DISPLAY_ORDER: Record<string, number> = { sharepoint: 0, gdrive: 1, fileserver: 2 }

function sourceDisplayName(source: DashboardSource) {
  return source.id === 'sharepoint' ? 'SharePoint' : source.name
}

function isCaseStudyAccuracy(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
}

function parseLocalDate(dateValue: string | null | undefined) {
  if (!dateValue) return null
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateValue)
  if (dateOnly) {
    const year = Number(dateOnly[1])
    const month = Number(dateOnly[2])
    const day = Number(dateOnly[3])
    const check = new Date(year, month - 1, day)
    return check.getFullYear() === year && check.getMonth() + 1 === month && check.getDate() === day ? check : null
  }
  const date = new Date(dateValue)
  return Number.isFinite(date.getTime())
    ? new Date(date.getFullYear(), date.getMonth(), date.getDate())
    : null
}

function isInCurrentMonth(dateValue: string | null | undefined, now = new Date()) {
  const date = parseLocalDate(dateValue)
  return Boolean(date && date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth())
}

function distributePercentages(values: number[], total: number) {
  if (total <= 0) return values.map(() => 0)
  const exact = values.map((value) => (value / total) * 100)
  const percentages = exact.map(Math.floor)
  const remaining = 100 - percentages.reduce((sum, value) => sum + value, 0)
  const order = exact.map((value, index) => ({ index, fraction: value - percentages[index] }))
    .sort((a, b) => b.fraction - a.fraction)
  for (let index = 0; index < remaining; index += 1) percentages[order[index].index] += 1
  return percentages
}

function buildIndexedTrend(documents: OverviewDocument[], range: Range, now = new Date()) {
  const days = range === '7D' ? 7 : range === '30D' ? 30 : 90
  const bucketDays = range === '7D' ? 1 : range === '30D' ? 5 : 15
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const firstDay = new Date(today)
  firstDay.setDate(today.getDate() - days + 1)
  const buckets = Array.from({ length: Math.ceil(days / bucketDays) }, (_, index) => {
    const start = new Date(firstDay)
    start.setDate(firstDay.getDate() + index * bucketDays)
    const end = new Date(start)
    end.setDate(start.getDate() + bucketDays)
    const label = range === '7D'
      ? new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(start)
      : new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(start)
    const matching = documents.filter((document) => {
      const indexedDate = parseLocalDate(document.indexed)
      return indexedDate && indexedDate >= start && indexedDate < end && indexedDate <= today
    })
    return {
      label,
      docs: matching.length,
      chunks: matching.reduce((sum, document) => sum + (document.chunks ?? 0), 0),
    }
  })
  return buckets
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

function Kpi({ icon, label, value, tag, loading = false, children }: { icon: ReactNode; label: string; value: string; tag?: 'case'; loading?: boolean; children?: ReactNode }) {
  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand">{icon}</span>
        {tag && <DataTag kind={tag} />}
      </div>
      <p className="label">{label}</p>
      {loading ? <Skeleton className="h-9 w-24" /> : <CountUp value={value} className="text-[34px] font-semibold leading-none tracking-tightest" />}
      <div className="min-h-5 text-[13px] text-ink-muted">{loading ? <Skeleton className="mt-1 h-3 w-4/5" /> : children}</div>
    </Card>
  )
}

const RANGES: { value: Range; label: string }[] = [
  { value: '7D', label: '7D' },
  { value: '30D', label: '30D' },
  { value: '90D', label: '90D' },
]

export default function Overview({ onAsk }: { onAsk: (q: string) => void }) {
  const [range, setRange] = useState<Range>('30D')
  const [q, setQ] = useState('')
  const [documents, setDocuments] = useState<OverviewDocument[]>([])
  const [sources, setSources] = useState<DashboardSource[]>([])
  const [caseStudyAccuracy, setCaseStudyAccuracy] = useState<number | null>(null)
  const [documentsError, setDocumentsError] = useState('')
  const [sourcesError, setSourcesError] = useState('')
  const [caseStudyError, setCaseStudyError] = useState('')
  const [queryActivity, setQueryActivity] = useState<QueryActivityPoint[]>([])
  const [queryActivityAvailable, setQueryActivityAvailable] = useState(false)
  const [queryActivityLoading, setQueryActivityLoading] = useState(true)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reload, setReload] = useState(0)
  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')
    Promise.allSettled([
      apiRequest<ApiList<OverviewDocument>>('/api/documents'),
      apiRequest<ApiList<DashboardSource>>('/api/sources'),
      apiRequest<ApiList<CaseStudy>>('/api/case-study'),
    ]).then(([documentResult, sourceResult, caseStudyResult]) => {
      if (!active) return
      const errors: string[] = []
      if (documentResult.status === 'fulfilled') {
        setDocuments(documentResult.value.data)
        setDocumentsError('')
      } else {
        const message = documentResult.reason instanceof ApiError ? documentResult.reason.message : 'Document metrics could not be loaded.'
        setDocuments([])
        setDocumentsError(message)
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
      if (caseStudyResult.status === 'fulfilled') {
        const accuracy = caseStudyResult.value.data?.[0]?.facts?.accuracy
        if (isCaseStudyAccuracy(accuracy)) {
          setCaseStudyAccuracy(accuracy)
          setCaseStudyError('')
        } else {
          const message = 'Accuracy is unavailable.'
          setCaseStudyAccuracy(null)
          setCaseStudyError(message)
          errors.push(message)
        }
      } else {
        const message = caseStudyResult.reason instanceof ApiError ? caseStudyResult.reason.message : 'Metrics could not be loaded.'
        setCaseStudyAccuracy(null)
        setCaseStudyError(message)
        errors.push(message)
      }
      setLoadError(errors.join(' '))
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [reload])
  useEffect(() => {
    let active = true
    setQueryActivityLoading(true)
    apiRequest<AnalyticsQueryActivityResponse>(`/api/analytics?range=${range}`).then((result) => {
      if (!active) return
      setQueryActivity(result.data.queryActivity)
      setQueryActivityAvailable(result.data.availability.queryActivity)
    }).catch(() => {
      if (!active) return
      setQueryActivity([])
      setQueryActivityAvailable(false)
    }).finally(() => { if (active) setQueryActivityLoading(false) })
    return () => { active = false }
  }, [range, reload])
  const indexedDocuments = documents.filter((document) => document.status === 'Indexed')
  const indexedChunkTotal = getIndexedChunkTotal(documents)
  const indexedChunksComplete = indexedChunkTotal !== null
  const indexedDatesComplete = indexedDocuments.every((document) => parseLocalDate(document.indexed) !== null)
  const documentsAddedThisMonth = indexedDocuments.filter((document) => isInCurrentMonth(document.indexed)).length
  const indexedTrend = indexedDatesComplete ? buildIndexedTrend(indexedDocuments, range) : null
  const chunkTrend = indexedDatesComplete && indexedChunksComplete ? indexedTrend : null
  const orderedSources = [...sources].sort((a, b) => (SOURCE_DISPLAY_ORDER[a.id] ?? 99) - (SOURCE_DISPLAY_ORDER[b.id] ?? 99))
  const sourceById = new Map(orderedSources.map((source) => [source.id, source]))
  const connectedSources = orderedSources.filter((source) => source.status === 'connected' || source.status === 'syncing')
  const sourceChunkTotals = new Map<string, number>()
  if (indexedChunksComplete) {
    for (const document of indexedDocuments) {
      const sourceId = document.source
      sourceChunkTotals.set(sourceId, (sourceChunkTotals.get(sourceId) ?? 0) + (document.chunks ?? 0))
    }
  }
  const sourceEntries = [...sourceChunkTotals.entries()]
    .filter(([, chunks]) => chunks > 0)
    .sort(([a], [b]) => (SOURCE_DISPLAY_ORDER[a] ?? 99) - (SOURCE_DISPLAY_ORDER[b] ?? 99))
  const sourceDistribution = sourceEntries.map(([id, chunks]) => ({ id, chunks }))
  const sourceDistributionTotal = sourceDistribution.reduce((sum, source) => sum + source.chunks, 0)
  const sourcePercentages = distributePercentages(sourceDistribution.map((source) => source.chunks), sourceDistributionTotal)
  const distribution = sourceDistribution.map((source, index) => ({
    name: sourceById.has(source.id)
      ? sourceDisplayName(sourceById.get(source.id)!)
      : SOURCE_LABEL[source.id as SourceId] ?? source.id,
    value: sourcePercentages[index],
    tone: SOURCE_TONES[source.id] ?? 'warn',
  }))
  const statusBreakdown = [
    { name: 'Indexed', value: documents.filter((document) => document.status === 'Indexed').length, tone: 'brand' as ChartTone },
    { name: 'Processing', value: documents.filter((document) => document.status === 'Processing').length, tone: 'soft' as ChartTone },
    { name: 'Queued', value: documents.filter((document) => document.status === 'Queued').length, tone: 'softer' as ChartTone },
    { name: 'Failed', value: documents.filter((document) => document.status === 'Failed').length, tone: 'warn' as ChartTone },
  ]
  const statusTotal = statusBreakdown.reduce((sum, status) => sum + status.value, 0)
  const ask = (e: FormEvent) => {
    e.preventDefault()
    if (q.trim()) onAsk(q.trim())
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={<Pill tone="brand" dot className="mb-4 border border-brand-100 bg-surface">Pilot workspace · charts use data from database</Pill>}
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
        <Kpi icon={<FileStack size={18} />} label="Total Documents Indexed" value={documentsError ? 'Unavailable' : indexedDocuments.length.toLocaleString('en-US')} loading={loading}>
          {documentsError ? 'Document metrics unavailable' : !indexedDatesComplete ? 'Monthly indexed count unavailable' : <><span className="font-semibold text-ok">+{documentsAddedThisMonth.toLocaleString('en-US')}</span> this month </>}
        </Kpi>
        <Kpi icon={<Layers size={18} />} label="Document Chunks Processed" value={documentsError || indexedChunkTotal === null ? 'Unavailable' : indexedChunkTotal.toLocaleString('en-US')} tag="case" loading={loading}>
          {documentsError || indexedChunkTotal === null ? 'Chunk totals unavailable' : 'Searchable passages with source metadata'}
        </Kpi>
        <Kpi icon={<Database size={18} />} label="Connected Data Sources" value={sourcesError ? 'Unavailable' : String(connectedSources.length)} tag="case" loading={loading}>
          {sourcesError ? 'Data source details unavailable' : <span className="flex flex-wrap gap-1.5">
            {connectedSources.map((source) => <Pill key={source.id} tone="brand" className="!py-0.5 !font-medium">{sourceDisplayName(source)}</Pill>)}
          </span>}
        </Kpi>
        <Kpi icon={<Target size={18} />} label="AI Query Accuracy" value={caseStudyError || caseStudyAccuracy === null ? 'Unavailable' : `${caseStudyAccuracy}%`} tag="case" loading={loading}>
          {caseStudyError || caseStudyAccuracy === null ? <span>Figure unavailable</span> : <Progress value={caseStudyAccuracy} className="mt-1" />}
        </Kpi>
      </motion.section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="flex flex-col gap-5 p-6 xl:col-span-2">
          <CardHeader
            title="Document indexing activity"
            subtitle="Documents ingested per period"
            right={<Segmented label="Time range" options={RANGES} value={range} onChange={setRange} size="sm" />}
          />
          {loading ? <ChartSkeleton kind="bar" height={260} />
            : documentsError || indexedTrend === null ? <p className="py-10 text-center text-sm text-ink-muted">Indexed document history unavailable.</p>
              : <BarTrend key={range} data={indexedTrend} dataKey="docs" name="Documents" height={260} />}
        </Card>
        <Card className="flex flex-col gap-5 p-6">
          <CardHeader title="Source distribution" subtitle="Share of Indexed chunks · from workspace records" />
          {loading ? <DonutSkeleton size={150} /> : <Donut data={distribution} center={sourcesError ? '—' : String(connectedSources.length)} centerSub="active sources" height={190} />}
          {loading ? (
            <div className="flex flex-col gap-2 px-3">{[0, 1, 2].map((item) => <div key={item} className="flex items-center justify-between"><Skeleton className="h-3 w-28" /><Skeleton className="h-3 w-10" /></div>)}</div>
          ) : distribution.length > 0 && indexedChunkTotal !== null ? (
            <Legend items={distribution.map((source) => ({ name: source.name, value: `${source.value}%`, tone: source.tone }))} />
          ) : documentsError || indexedChunkTotal === null ? (
            <p className="text-center text-sm text-ink-muted">Source distribution unavailable.</p>
          ) : (
            <p className="text-center text-sm text-ink-muted">No indexed chunks by source yet.</p>
          )}
          <Link href="/sources" className="mt-auto inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:underline">
            Network file servers are ready to connect <ArrowRight size={14} />
          </Link>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card className="flex flex-col gap-4 p-6">
          <CardHeader title="Knowledge indexing trends" subtitle={`Indexed document chunks · ${range} · from workspace records`} />
          {loading ? <ChartSkeleton kind="area" height={200} />
            : documentsError || chunkTrend === null ? <p className="py-10 text-center text-sm text-ink-muted">Indexed chunk history unavailable.</p>
              : <AreaTrend key={'c' + range} data={chunkTrend} dataKey="chunks" name="Chunks" height={200} />}
        </Card>
        <Card className="flex flex-col gap-4 p-6">
          <CardHeader title="AI query activity" subtitle={<span className="flex items-center gap-2">Questions asked · {range} <DataTag kind="sample" /></span>} />
          {queryActivityLoading
            ? <ChartSkeleton kind="area" height={200} />
            : queryActivityAvailable
              ? <AreaTrend key={'q' + range} data={queryActivity} dataKey="queries" name="Queries" height={200} />
              : <div className="flex min-h-[200px] items-center justify-center text-center text-sm text-ink-muted">Search activity history is unavailable.</div>}
        </Card>
        <Card className="flex flex-col gap-4 p-6 lg:col-span-2 xl:col-span-1">
          <CardHeader title="Document processing status" subtitle="Across all sources · from this workspace" right={<Link href="/documents" className="text-[13px] font-medium text-brand-600 hover:underline">View all</Link>} />
          {loading ? <div role="status" aria-label="Loading document statuses" className="flex flex-col gap-5 py-2">{[0, 1, 2, 3].map((item) => <div key={item} className="flex flex-col gap-2"><div className="flex items-center justify-between"><Skeleton className="h-3 w-24" /><Skeleton className="h-3 w-8" /></div><Skeleton className="h-2 w-full rounded-full" /></div>)}</div>
            : documentsError ? <p className="py-10 text-center text-sm text-ink-muted">Document status counts unavailable.</p>
              : <motion.ul variants={listVariants} className="flex flex-col gap-4">
            {statusBreakdown.map((s) => (
              <li key={s.name} className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-ink-2"><Swatch tone={s.tone} />{s.name}</span>
                  <span className="font-semibold tabular-nums">{s.value.toLocaleString('en-US')}</span>
                </div>
                  <Progress value={statusTotal > 0 ? (s.value / statusTotal) * 100 : 0} tone={s.name === 'Failed' ? 'warn' : 'brand'} />
              </li>
            ))}
          </motion.ul>
          }
        </Card>
      </div>

      <Section>
        <p className="text-xs leading-relaxed text-ink-muted">
          Workspace document totals, source distribution, indexed document and chunk trends, and processing statuses are calculated from persisted records. Search activity history is unavailable until searches include timestamps.
        </p>
      </Section>
    </div>
  )
}
