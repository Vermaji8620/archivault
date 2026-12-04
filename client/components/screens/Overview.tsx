'use client'

import Link from 'next/link'
import { motion } from 'framer-motion'
import { ArrowRight, Database, FileStack, Layers, Sparkles, Target, Upload } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { AreaTrend, BarTrend, Donut, Legend, Swatch } from '../charts'
import { Card, CardHeader, CountUp, DataTag, PageHeader, Pill, Progress, Section, Segmented } from '../ui'
import { ANSWERS, CASE_STUDY, INGESTION, QUERIES, SOURCE_SPLIT, STATUS_BREAKDOWN, USER } from '../../lib/data'
import type { Range } from '../../lib/data'
import { listVariants } from '../../lib/motion'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

function Kpi({ icon, label, value, tag, children }: { icon: ReactNode; label: string; value: string; tag: 'case' | 'sample'; children?: ReactNode }) {
  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand">{icon}</span>
        <DataTag kind={tag} />
      </div>
      <p className="label">{label}</p>
      <CountUp value={value} className="text-[34px] font-semibold leading-none tracking-tightest" />
      <div className="text-[13px] text-ink-muted">{children}</div>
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
  const total = STATUS_BREAKDOWN.reduce((s, d) => s + d.value, 0)
  const ask = (e: FormEvent) => {
    e.preventDefault()
    if (q.trim()) onAsk(q.trim())
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={<Pill tone="brand" dot className="mb-4 border border-brand-100 bg-surface">Pilot workspace · charts use sample data</Pill>}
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

      <motion.section variants={listVariants} aria-label="Key metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={<FileStack size={18} />} label="Total Documents Indexed" value="9,287" tag="sample">
          <span className="font-semibold text-ok">+1,040</span> this month
        </Kpi>
        <Kpi icon={<Layers size={18} />} label="Document Chunks Processed" value={CASE_STUDY.chunks} tag="case">
          Searchable passages with source metadata
        </Kpi>
        <Kpi icon={<Database size={18} />} label="Connected Data Sources" value={String(CASE_STUDY.activeConnectors)} tag="case">
          <span className="flex flex-wrap gap-1.5">
            <Pill tone="brand" className="!py-0.5 !font-medium">SharePoint</Pill>
            <Pill tone="brand" className="!py-0.5 !font-medium">Google Drive</Pill>
          </span>
        </Kpi>
        <Kpi icon={<Target size={18} />} label="AI Query Accuracy" value={CASE_STUDY.accuracy + '%'} tag="case">
          <Progress value={CASE_STUDY.accuracy} className="mt-1" />
        </Kpi>
      </motion.section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="flex flex-col gap-5 p-6 xl:col-span-2">
          <CardHeader
            title="Document ingestion activity"
            subtitle={<span className="flex items-center gap-2">Documents ingested per period <DataTag kind="sample" /></span>}
            right={<Segmented label="Time range" options={RANGES} value={range} onChange={setRange} size="sm" />}
          />
          <BarTrend key={range} data={INGESTION[range]} dataKey="docs" name="Documents" height={260} />
        </Card>
        <Card className="flex flex-col gap-5 p-6">
          <CardHeader title="Source distribution" subtitle={<span className="flex items-center gap-2">Share of indexed chunks <DataTag kind="sample" /></span>} />
          <Donut data={SOURCE_SPLIT} center="2" centerSub="active sources" height={190} />
          <Legend items={SOURCE_SPLIT.map((s) => ({ name: s.name, value: s.value + '%', tone: s.tone }))} />
          <Link href="/sources" className="mt-auto inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:underline">
            Network file servers are ready to connect <ArrowRight size={14} />
          </Link>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card className="flex flex-col gap-4 p-6">
          <CardHeader title="Knowledge indexing trends" subtitle={<span className="flex items-center gap-2">Thousand chunks indexed · {range} <DataTag kind="sample" /></span>} />
          <AreaTrend key={'c' + range} data={INGESTION[range]} dataKey="chunks" name="K chunks" height={200} />
        </Card>
        <Card className="flex flex-col gap-4 p-6">
          <CardHeader title="AI query activity" subtitle={<span className="flex items-center gap-2">Questions asked · {range} <DataTag kind="sample" /></span>} />
          <AreaTrend key={'q' + range} data={QUERIES[range]} dataKey="queries" name="Queries" height={200} />
        </Card>
        <Card className="flex flex-col gap-4 p-6 lg:col-span-2 xl:col-span-1">
          <CardHeader title="Document processing status" subtitle={<span className="flex items-center gap-2">Across all sources <DataTag kind="sample" /></span>} right={<Link href="/documents" className="text-[13px] font-medium text-brand-600 hover:underline">View all</Link>} />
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
          Figures tagged “Case study” come from the ArchiVault case study (500K+ chunks, 84% query accuracy, 2 active connectors). Figures tagged “Sample” are illustrative and not connected to live systems.
        </p>
      </Section>
    </div>
  )
}
