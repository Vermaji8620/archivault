'use client'

import { motion } from 'framer-motion'
import { Clock3, FileStack, MessagesSquare, Target } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { AccuracyLine, AreaTrend, BarTrend, ChartSkeleton, Donut, DonutSkeleton, Legend, StackedBars, Swatch } from '../charts'
import type { ChartTone } from '../../lib/theme'
import { Card, CardHeader, CountUp, DataTag, PageHeader, Section, Segmented, Skeleton } from '../ui'
import { ApiError, apiRequest } from '../../lib/api'
import { listVariants } from '../../lib/motion'

type Range = '7D' | '30D' | '90D'
type AnalyticsData = {
  range: Range
  summary: {
    documentsIngested: number
    queries: number
    queriesAnswered: number
    indexedChunks: number | null
    indexedDocuments: number
    failedDocuments: number
    searches: number
    matchedSearches: number
    syncRuns: number
    completedSyncRuns: number
    medianRetrievalTime: number
    answerAccuracy: number | null
  }
  documentIngestion: { label: string; docs: number }[]
  ingestion: { label: string; Indexed: number; Failed: number }[]
  retrievalActivity: { label: string; queries: number }[]
  accuracyHistory: { label: string; accuracy: number }[]
  retrievedCategories: { name: string; value: number }[]
  sourceDistribution: { name: string; count: number; value: number; tone: ChartTone }[]
  availability: {
    documentIngestion: boolean
    indexedChunks: boolean
    ingestion: boolean
    searches: boolean
    answeredSearches: boolean
    accuracyHistory: boolean
    syncs: boolean
    sources: boolean
    answerAccuracy: boolean
    retrievalLatency: boolean
    retrievedCategories: boolean
  }
}

function Stat({ icon, label, value, note, tag, loading = false }: { icon: ReactNode; label: string; value: string; note: string; tag?: 'case'; loading?: boolean }) {
  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex items-center justify-between"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand">{icon}</span>{tag && <DataTag kind={tag} />}</div>
      <p className="label">{label}</p>
      {loading ? <Skeleton className="h-8 w-24" /> : <CountUp key={value} value={value} className="text-[30px] font-semibold leading-none tracking-tightest" />}
      {loading ? <Skeleton className="h-3 w-4/5" /> : <p className="text-[13px] text-ink-muted">{note}</p>}
    </Card>
  )
}

function Unavailable({ detail, height = 240 }: { detail: string; height?: number }) {
  return <div className="flex items-center justify-center rounded-2xl border border-dashed border-line px-5 text-center text-sm text-ink-muted" style={{ minHeight: height }}>Unavailable: {detail}</div>
}

function sourceDisplayLabel(name: string) {
  return name.toLowerCase() === 'microsoft sharepoint' ? 'SharePoint' : name
}

export default function Analytics() {
  const [range, setRange] = useState<Range>('30D')
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setData(null)
    apiRequest<{ data: AnalyticsData }>(`/api/analytics?range=${range}`)
      .then((response) => { if (active) setData(response.data) })
      .catch((loadError) => {
        if (active) setError(loadError instanceof ApiError ? loadError.message : 'Analytics could not be loaded.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [range, refreshKey])

  const selectedSource = data?.sourceDistribution.slice().sort((left, right) => right.value - left.value)[0]
  const maxCategoryValue = Math.max(0, ...(data?.retrievedCategories.map((category) => category.value) ?? []))
  const chunkNote = loading ? 'In the selected period · loading chunk totals' : data?.availability.indexedChunks
    ? `In the selected period · ${data.summary.indexedChunks?.toLocaleString()} chunks overall`
    : 'In the selected period · chunks overall unavailable'
  const footerAccuracy = data?.summary.answerAccuracy === null || data?.summary.answerAccuracy === undefined
    ? '—'
    : `${data.summary.answerAccuracy}%`
  const footerIndexedChunks = data?.availability.indexedChunks && data.summary.indexedChunks !== null
    ? data.summary.indexedChunks.toLocaleString('en-US')
    : 'Unavailable'

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Analytics"
        subtitle="How your firm searches, what it finds, and how reliably ArchiVault answers."
        actions={<Segmented label="Time range" value={range} onChange={setRange} options={[{ value: '7D', label: 'Last 7 days' }, { value: '30D', label: '30 days' }, { value: '90D', label: '90 days' }]} />}
      />

      {error && <div className="flex items-center justify-between gap-4 rounded-2xl border border-warn/30 bg-warn-50 p-4 text-sm text-warn" role="alert"><span>{error}</span><button className="btn-secondary !min-h-[36px]" onClick={() => setRefreshKey((current) => current + 1)}>Retry</button></div>}

      <motion.section variants={listVariants} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Analytics summary">
        <Stat icon={<FileStack size={18} />} label="Documents ingested" value={!data?.availability.documentIngestion ? 'Unavailable' : data.summary.documentsIngested.toLocaleString()} note={chunkNote} loading={loading} />
        <Stat icon={<MessagesSquare size={18} />} label="AI queries performed" value={!data?.availability.searches ? 'Unavailable' : data.summary.queries.toLocaleString()} note="Questions asked in the selected period" loading={loading} />
        <Stat icon={<Target size={18} />} label="AI answer accuracy" value={!data?.availability.answerAccuracy || data.summary.answerAccuracy === null ? 'Unavailable' : `${data.summary.answerAccuracy}%`} note="Reviewer-verified answers" tag="case" loading={loading} />
        <Stat icon={<Clock3 size={18} />} label="Median retrieval time" value={data ? `${data.summary.medianRetrievalTime.toFixed(1)}s` : 'Unavailable'} note="From question to cited answer" loading={loading} />
      </motion.section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card className="flex flex-col gap-5 p-6">
          <CardHeader title="Document ingestion" subtitle="Documents ingested per period" />
          {loading ? <ChartSkeleton kind="bar" height={250} /> : data?.availability.documentIngestion
            ? <BarTrend key={'i' + range} data={data.documentIngestion} dataKey="docs" name="Documents" height={250} />
            : <Unavailable detail="ingestion timestamps are not recorded." />}
        </Card>
        <Card className="flex flex-col gap-5 p-6">
          <CardHeader title="AI answer accuracy" subtitle={<span className="flex items-center gap-2">Reviewer-verified answers over time · currently {data?.availability.answerAccuracy && data.summary.answerAccuracy !== null ? `${data.summary.answerAccuracy}%` : 'Unavailable'} <DataTag kind="case" /></span>} />
          {loading ? <ChartSkeleton kind="area" height={250} /> : data?.availability.accuracyHistory
            ? <AccuracyLine key={'a' + range} data={data.accuracyHistory} height={250} />
            : <Unavailable detail="reviewer-verified accuracy history is not recorded." height={250} />}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="flex flex-col gap-5 p-6 lg:col-span-2">
          <CardHeader title="Knowledge retrieval activity" subtitle="Queries answered per period" />
          {loading ? <ChartSkeleton kind="area" height={240} /> : data?.availability.answeredSearches
            ? <AreaTrend key={'q' + range} data={data.retrievalActivity} dataKey="queries" name="Queries" height={240} />
            : <Unavailable detail="search records do not include matched answers." height={240} />}
        </Card>
        <Card className="flex flex-col gap-5 p-6">
          <CardHeader title="Source-wise distribution" subtitle="Share of indexed documents" />
          {loading ? <><DonutSkeleton size={150} /><div className="flex flex-col gap-2 px-3">{[0, 1, 2].map((item) => <div key={item} className="flex items-center justify-between"><Skeleton className="h-3 w-28" /><Skeleton className="h-3 w-10" /></div>)}</div></> : data?.availability.sources && selectedSource ? (
            <>
              <Donut data={data.sourceDistribution} center={`${selectedSource.value}%`} centerSub={sourceDisplayLabel(selectedSource.name)} height={180} />
              <Legend items={data.sourceDistribution.map((source) => ({ name: sourceDisplayLabel(source.name), value: `${source.value}%`, tone: source.tone }))} />
            </>
          ) : <Unavailable detail="there are no indexed documents to calculate a source share." height={180} />}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card className="flex flex-col gap-5 p-6 lg:col-span-3">
          <CardHeader
            title="Processing trends"
            subtitle="Indexed and failed documents per period"
            right={<div className="flex gap-4 text-[13px] text-ink-2"><span className="flex items-center gap-1.5"><Swatch tone="brand" />Indexed</span><span className="flex items-center gap-1.5"><Swatch tone="warn" />Failed</span></div>}
          />
          {loading ? <ChartSkeleton kind="stacked" height={240} /> : data?.availability.ingestion
            ? <StackedBars key={'p' + range} data={data.ingestion} keys={[{ key: 'Indexed', tone: 'brand' }, { key: 'Failed', tone: 'warn' }]} height={240} />
            : <Unavailable detail="ingestion status history is not recorded." height={240} />}
        </Card>
        <Card className="flex flex-col gap-5 p-6 lg:col-span-2">
          <CardHeader title="Most retrieved knowledge" subtitle="Share of cited documents by category" />
          {loading ? (
            <div role="status" aria-label="Loading retrieved knowledge categories" className="flex flex-col gap-3.5">
              {[0, 1, 2, 3, 4, 5].map((item) => <div key={item} className="grid grid-cols-[minmax(0,130px)_1fr_40px] items-center gap-3"><Skeleton className="h-4 w-24" /><Skeleton className="h-5 w-full rounded-md" /><Skeleton className="h-4 w-8" /></div>)}
            </div>
          ) : data?.availability.retrievedCategories ? (
            <motion.ul variants={listVariants} className="flex flex-col gap-3.5">
              {data.retrievedCategories.map((category, index) => (
                <li key={category.name} className="grid grid-cols-[minmax(0,130px)_1fr_40px] items-center gap-3 text-sm">
                  <span className="truncate text-ink-2">{category.name}</span>
                  <span className="h-5 overflow-hidden rounded-md bg-canvas">
                    <motion.span key={`${range}-${category.name}`} className={`block h-full rounded-md ${index === 0 ? 'bg-brand' : 'bg-brand/70'}`} initial={{ width: 0 }} animate={{ width: `${maxCategoryValue > 0 ? category.value / maxCategoryValue * 100 : 0}%` }} transition={{ duration: 0.8, delay: index * 0.06 }} />
                  </span>
                  <span className="text-right font-semibold tabular-nums">{category.value}%</span>
                </li>
              ))}
            </motion.ul>
          ) : <Unavailable detail="cited documents are not recorded by category." height={190} />}
        </Card>
      </div>

      <Section>
        <p className="text-xs leading-relaxed text-ink-muted">The {footerAccuracy} answer accuracy is from the ArchiVault. This workspace has {footerIndexedChunks} indexed document chunks.</p>
      </Section>
    </div>
  )
}
