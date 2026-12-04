'use client'

import { useReducedMotion } from 'framer-motion'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useChartColors } from '../../lib/theme'
import type { ChartTone } from '../../lib/theme'

type Datum = Record<string, string | number>

function TooltipBox({ active, payload, label, unit }: { active?: boolean; payload?: { name?: string; value?: number | string; color?: string }[]; label?: string; unit?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-[13px] shadow-lift">
      {label && <p className="mb-1 font-semibold text-ink">{label}</p>}
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 text-ink-2">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          {p.name}: <span className="font-semibold text-ink">{typeof p.value === 'number' ? p.value.toLocaleString('en-US') : p.value}{unit}</span>
        </p>
      ))}
    </div>
  )
}

function useAxis() {
  const c = useChartColors()
  return { c, tick: { fontSize: 12, fill: c.axis } }
}

export function AreaTrend({ data, dataKey, name, height = 240, unit }: { data: Datum[]; dataKey: string; name: string; height?: number; unit?: string }) {
  const anim = !useReducedMotion()
  const { c, tick } = useAxis()
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id={'g-' + dataKey} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={c.brand} stopOpacity={0.22} />
            <stop offset="100%" stopColor={c.brand} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={c.grid} />
        <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={16} />
        <YAxis tick={tick} axisLine={false} tickLine={false} width={48} />
        <Tooltip content={<TooltipBox unit={unit} />} cursor={{ stroke: c.softer }} />
        <Area type="monotone" dataKey={dataKey} name={name} stroke={c.brand} strokeWidth={2.5} fill={'url(#g-' + dataKey + ')'} isAnimationActive={anim} animationDuration={1100} activeDot={{ r: 5, strokeWidth: 2, stroke: c.dotStroke }} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function BarTrend({ data, dataKey, name, height = 240, highlightLast = true }: { data: Datum[]; dataKey: string; name: string; height?: number; highlightLast?: boolean }) {
  const anim = !useReducedMotion()
  const { c, tick } = useAxis()
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={c.grid} />
        <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={8} />
        <YAxis tick={tick} axisLine={false} tickLine={false} width={48} />
        <Tooltip content={<TooltipBox />} cursor={{ fill: c.cursor }} />
        <Bar dataKey={dataKey} name={name} radius={[8, 8, 4, 4]} maxBarSize={44} isAnimationActive={anim} animationDuration={900}>
          {data.map((_, i) => (
            <Cell key={i} fill={highlightLast && i === data.length - 1 ? c.brand : c.softer} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export function StackedBars({ data, keys, height = 240 }: { data: Datum[]; keys: { key: string; tone: ChartTone }[]; height?: number }) {
  const anim = !useReducedMotion()
  const { c, tick } = useAxis()
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={c.grid} />
        <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={8} />
        <YAxis tick={tick} axisLine={false} tickLine={false} width={48} />
        <Tooltip content={<TooltipBox />} cursor={{ fill: c.cursor }} />
        {keys.map((k, i) => (
          <Bar key={k.key} dataKey={k.key} name={k.key} stackId="a" fill={c[k.tone]} maxBarSize={40} radius={i === keys.length - 1 ? [6, 6, 0, 0] : undefined} isAnimationActive={anim} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}

export function AccuracyLine({ data, height = 240, target = 85 }: { data: Datum[]; height?: number; target?: number }) {
  const anim = !useReducedMotion()
  const { c, tick } = useAxis()
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={c.grid} />
        <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={16} />
        <YAxis tick={tick} axisLine={false} tickLine={false} width={48} domain={[70, 90]} unit="%" />
        <Tooltip content={<TooltipBox unit="%" />} cursor={{ stroke: c.softer }} />
        <ReferenceLine y={target} stroke={c.refLine} strokeDasharray="5 5" label={{ value: `Target ${target}%`, position: 'insideTopRight', fontSize: 12, fill: c.axis }} />
        <Line type="monotone" dataKey="accuracy" name="Accuracy" stroke={c.brand} strokeWidth={2.5} dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: c.dotStroke }} isAnimationActive={anim} animationDuration={1300} />
      </LineChart>
    </ResponsiveContainer>
  )
}

export function Donut({ data, height = 200, center, centerSub }: { data: { name: string; value: number; tone: ChartTone }[]; height?: number; center?: string; centerSub?: string }) {
  const anim = !useReducedMotion()
  const c = useChartColors()
  return (
    <div className="relative" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="66%" outerRadius="92%" paddingAngle={2} stroke="none" startAngle={90} endAngle={-270} isAnimationActive={anim} animationDuration={1000}>
            {data.map((d) => (
              <Cell key={d.name} fill={c[d.tone]} />
            ))}
          </Pie>
          <Tooltip content={<TooltipBox unit="%" />} />
        </PieChart>
      </ResponsiveContainer>
      {center && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold tracking-tight">{center}</span>
          {centerSub && <span className="text-xs text-ink-muted">{centerSub}</span>}
        </div>
      )}
    </div>
  )
}

export function Legend({ items }: { items: { name: string; value: string; tone: ChartTone }[] }) {
  const c = useChartColors()
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((i) => (
        <li key={i.name} className="flex items-center gap-2.5 text-sm">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: c[i.tone] }} />
          <span className="flex-1 text-ink-2">{i.name}</span>
          <span className="font-semibold tabular-nums">{i.value}</span>
        </li>
      ))}
    </ul>
  )
}

/** A small colored square, matching a chart tone. */
export function Swatch({ tone }: { tone: ChartTone }) {
  const c = useChartColors()
  return <span className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: c[tone] }} />
}
