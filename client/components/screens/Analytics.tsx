'use client'

import { motion } from 'framer-motion'
import { Clock3, FileStack, MessagesSquare, Target } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { AccuracyLine, AreaTrend, BarTrend, Donut, Legend, StackedBars, Swatch } from '../charts'
import { useChartColors } from '../../lib/theme'
import { Card, CardHeader, CountUp, DataTag, PageHeader, Section, Segmented } from '../ui'
import { CASE_STUDY, CATEGORIES, INGESTION, QUERIES, SOURCE_SPLIT } from '../../lib/data'
import type { Range } from '../../lib/data'
import { ease, listVariants } from '../../lib/motion'

const TOTALS: Record<Range, { docs: string; queries: string; latency: string }> = {
  '7D': { docs: '1,351', queries: '2,618', latency: '1.3s' },
  '30D': { docs: '6,660', queries: '14,440', latency: '1.4s' },
  '90D': { docs: '24,020', queries: '34,850', latency: '1.5s' },
}

function Stat({ icon, label, value, note, tag }: { icon: ReactNode; label: string; value: string; note: string; tag: 'case' | 'sample' }) {
  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex items-center justify-between"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand">{icon}</span><DataTag kind={tag} /></div>
      <p className="label">{label}</p>
      <CountUp key={value} value={value} className="text-[30px] font-semibold leading-none tracking-tightest" />
      <p className="text-[13px] text-ink-muted">{note}</p>
    </Card>
  )
}

export default function Analytics() {
  const colors = useChartColors()
  const [range, setRange] = useState<Range>('30D')
  const t = TOTALS[range]
  const processing = useMemo(() => INGESTION[range].map((d, i) => ({ label: d.label, Indexed: Math.round(d.docs * 0.95), Failed: Math.max(1, Math.round(d.docs * (0.012 + ((i * 7) % 5) / 400))) })), [range])

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Analytics"
        subtitle="How your firm searches, what it finds, and how reliably ArchiVault answers."
        actions={<Segmented label="Time range" value={range} onChange={setRange} options={[{ value: '7D', label: 'Last 7 days' }, { value: '30D', label: '30 days' }, { value: '90D', label: '90 days' }]} />}
      />

      <motion.section variants={listVariants} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={<FileStack size={18} />} label="Documents ingested" value={t.docs} note={`In the selected period · ${CASE_STUDY.chunks} chunks overall`} tag="sample" />
        <Stat icon={<MessagesSquare size={18} />} label="AI queries performed" value={t.queries} note="Questions asked in the selected period" tag="sample" />
        <Stat icon={<Target size={18} />} label="AI answer accuracy" value={CASE_STUDY.accuracy + '%'} note="Reviewer-verified answers" tag="case" />
        <Stat icon={<Clock3 size={18} />} label="Median retrieval time" value={t.latency} note="From question to cited answer" tag="sample" />
      </motion.section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card className="flex flex-col gap-5 p-6">
          <CardHeader title="Document ingestion" subtitle={<span className="flex items-center gap-2">Documents ingested per period <DataTag kind="sample" /></span>} />
          <BarTrend key={'i' + range} data={INGESTION[range]} dataKey="docs" name="Documents" height={250} />
        </Card>
        <Card className="flex flex-col gap-5 p-6">
          <CardHeader title="AI answer accuracy" subtitle={<span className="flex items-center gap-2">Reviewer-verified answers over time · currently {CASE_STUDY.accuracy}% <DataTag kind="case" /></span>} />
          <AccuracyLine key={'a' + range} data={QUERIES[range]} height={250} />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="flex flex-col gap-5 p-6 lg:col-span-2">
          <CardHeader title="Knowledge retrieval activity" subtitle={<span className="flex items-center gap-2">Queries answered per period <DataTag kind="sample" /></span>} />
          <AreaTrend key={'q' + range} data={QUERIES[range]} dataKey="queries" name="Queries" height={240} />
        </Card>
        <Card className="flex flex-col gap-5 p-6">
          <CardHeader title="Source-wise distribution" subtitle={<span className="flex items-center gap-2">Share of indexed documents <DataTag kind="sample" /></span>} />
          <Donut data={SOURCE_SPLIT} center="62%" centerSub="SharePoint" height={180} />
          <Legend items={SOURCE_SPLIT.map((s) => ({ name: s.name, value: s.value + '%', tone: s.tone }))} />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card className="flex flex-col gap-5 p-6 lg:col-span-3">
          <CardHeader
            title="Processing trends"
            subtitle={<span className="flex items-center gap-2">Indexed and failed documents per period <DataTag kind="sample" /></span>}
            right={<div className="flex gap-4 text-[13px] text-ink-2"><span className="flex items-center gap-1.5"><Swatch tone="brand" />Indexed</span><span className="flex items-center gap-1.5"><Swatch tone="warn" />Failed</span></div>}
          />
          <StackedBars key={'p' + range} data={processing} keys={[{ key: 'Indexed', tone: 'brand' }, { key: 'Failed', tone: 'warn' }]} height={240} />
        </Card>
        <Card className="flex flex-col gap-5 p-6 lg:col-span-2">
          <CardHeader title="Most retrieved knowledge" subtitle={<span className="flex items-center gap-2">Share of cited documents by category <DataTag kind="sample" /></span>} />
          <motion.ul variants={listVariants} className="flex flex-col gap-3.5">
            {CATEGORIES.map((c, i) => (
              <li key={c.name} className="grid grid-cols-[minmax(0,130px)_1fr_40px] items-center gap-3 text-sm">
                <span className="truncate text-ink-2">{c.name}</span>
                <span className="h-5 overflow-hidden rounded-md bg-canvas">
                  <motion.span key={range} className="block h-full rounded-md" style={{ background: i === 0 ? colors.brand : colors.soft }} initial={{ width: 0 }} animate={{ width: (c.value / CATEGORIES[0].value) * 100 + '%' }} transition={{ duration: 0.8, delay: i * 0.06, ease }} />
                </span>
                <span className="text-right font-semibold tabular-nums">{c.value}%</span>
              </li>
            ))}
          </motion.ul>
        </Card>
      </div>

      <Section>
        <p className="text-xs leading-relaxed text-ink-muted">The 84% answer accuracy and 500K+ document chunks come from the ArchiVault case study. All other analytics are illustrative sample data and are not connected to live systems.</p>
      </Section>
    </div>
  )
}
