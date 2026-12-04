'use client'

import Link from 'next/link'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight, Clock, CornerDownLeft, FileSearch, Filter, History, RotateCcw, Search, ShieldCheck, Sparkles, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Card, FileBadge, PageHeader, Pill, Section, Segmented, SourceIcon, cx } from '../ui'
import { ANSWERS, DOCS, RECENT_SEARCHES, SOURCE_LABEL, formatDate } from '../../lib/data'
import type { Answer, SourceId } from '../../lib/data'
import { ease, fadeUp, listVariants } from '../../lib/motion'

type Phase = 'idle' | 'thinking' | 'streaming' | 'done'
type SourceFilter = 'all' | SourceId
type DateFilter = 'any' | '1y' | '5y'

const STEPS = ['Understanding your question', 'Searching 500K+ document chunks', 'Ranking the most relevant passages', 'Writing a grounded answer']

function fallback(q: string): Answer {
  return {
    q,
    scanned: 'demo mode',
    summary: 'In the live product, ArchiVault would search your connected SharePoint and Google Drive content for this question and cite every passage it uses.',
    points: [],
    closing: 'This demo only holds sample answers for the suggested questions. Try one of those to see a fully sourced answer.',
    citations: [],
  }
}

function words(s: string) {
  return s.split(' ')
}

export default function SearchPage({ initialQuery }: { initialQuery?: string }) {
  const reduce = useReducedMotion()
  const [draft, setDraft] = useState('')
  const [focused, setFocused] = useState(false)
  const [phase, setPhase] = useState<Phase>('idle')
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [step, setStep] = useState(0)
  const [shown, setShown] = useState(0)
  const [preview, setPreview] = useState<number | null>(null)
  const [recent, setRecent] = useState(RECENT_SEARCHES)
  const [source, setSource] = useState<SourceFilter>('all')
  const [date, setDate] = useState<DateFilter>('any')
  const [showFilters, setShowFilters] = useState(false)
  const timers = useRef<number[]>([])

  const clearTimers = () => {
    timers.current.forEach((t) => clearTimeout(t))
    timers.current = []
  }
  useEffect(() => clearTimers, [])

  const segments = useMemo(() => (answer ? [answer.summary, ...answer.points.map((p) => p.text), answer.closing] : []), [answer])
  const totalWords = useMemo(() => segments.reduce((n, s) => n + words(s).length, 0), [segments])

  // Stream the answer word by word.
  useEffect(() => {
    if (phase !== 'streaming') return
    if (reduce) {
      setShown(totalWords)
      setPhase('done')
      return
    }
    if (shown >= totalWords) {
      setPhase('done')
      return
    }
    const t = window.setTimeout(() => setShown((n) => Math.min(totalWords, n + 2)), 38)
    return () => clearTimeout(t)
  }, [phase, shown, totalWords, reduce])

  const run = (q: string) => {
    const text = q.trim()
    if (!text) return
    clearTimers()
    const match = ANSWERS.find((a) => a.q.toLowerCase() === text.toLowerCase()) ?? fallback(text)
    setDraft(text)
    setFocused(false)
    setAnswer(match)
    setPreview(null)
    setShown(0)
    setStep(0)
    setPhase('thinking')
    setRecent((r) => [text, ...r.filter((x) => x !== text)].slice(0, 5))
    const stepMs = reduce ? 0 : 520
    STEPS.forEach((_, i) => timers.current.push(window.setTimeout(() => setStep(i), i * stepMs)))
    timers.current.push(window.setTimeout(() => setPhase('streaming'), STEPS.length * stepMs))
  }

  useEffect(() => {
    if (initialQuery) run(initialQuery)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const submit = (e: FormEvent) => {
    e.preventDefault()
    run(draft)
  }

  const reset = () => {
    clearTimers()
    setPhase('idle')
    setAnswer(null)
    setDraft('')
    setPreview(null)
  }

  const suggestions = ANSWERS.map((a) => a.q).filter((q) => !draft || q.toLowerCase().includes(draft.toLowerCase()))

  // Filters narrow which sources the answer may cite.
  const cutoff = date === 'any' ? null : new Date(2026, 11, 4 - (date === '1y' ? 365 : 365 * 5))
  const citations = (answer?.citations ?? []).map((c, i) => ({ ...c, n: i + 1, doc: DOCS.find((d) => d.id === c.docId)! }))
  const visible = citations.filter((c) => (source === 'all' || c.doc.source === source) && (!cutoff || new Date(c.doc.indexed) >= cutoff))
  const hidden = citations.length - visible.length

  // Work out how much of each segment has streamed in.
  let budget = shown
  const reveal = segments.map((s) => {
    const w = words(s)
    const take = Math.max(0, Math.min(w.length, budget))
    budget -= w.length
    return { text: w.slice(0, take).join(' '), full: take === w.length }
  })

  const active = preview != null ? citations.find((c) => c.n === preview) : null
  const filtersOn = source !== 'all' || date !== 'any'

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="AI Knowledge Search" subtitle="Ask a question in plain language. Every answer is grounded in your firm's documents, with sources you can open and check." />

      <Section className="relative z-20">
        <form onSubmit={submit} className="relative">
          <div className={cx('flex items-center gap-2 rounded-[28px] border bg-surface p-2 pl-5 transition-shadow duration-300', focused ? 'border-brand-300 shadow-glow' : 'border-line shadow-card')}>
            <Search size={20} className="flex-none text-ink-muted" aria-hidden />
            <label htmlFor="ai-q" className="sr-only">Ask a question</label>
            <input
              id="ai-q"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setTimeout(() => setFocused(false), 150)}
              placeholder="What would you like to know from your archive?"
              autoComplete="off"
              className="min-h-[52px] min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ink-muted/80 sm:text-[17px]"
            />
            <button type="button" onClick={() => setShowFilters((v) => !v)} className={cx('icon-btn relative flex-none', filtersOn && 'text-brand')} aria-label="Search filters" aria-expanded={showFilters}>
              <Filter size={18} />
              {filtersOn && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-brand" />}
            </button>
            <motion.button whileTap={{ scale: 0.97 }} type="submit" disabled={phase === 'thinking' || phase === 'streaming'} className="btn-primary flex-none !min-h-[48px] !px-6">
              <Sparkles size={16} /> <span className="hidden sm:inline">Ask</span>
            </motion.button>
          </div>

          <AnimatePresence>
            {focused && suggestions.length > 0 && phase !== 'thinking' && (
              <motion.ul variants={fadeUp} initial="initial" animate="enter" exit="exit" className="absolute inset-x-0 top-[calc(100%+8px)] rounded-2xl border border-line bg-surface p-2 shadow-lift" role="listbox" aria-label="Suggestions">
                {suggestions.map((s) => (
                  <li key={s}>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => run(s)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-ink-2 hover:bg-canvas hover:text-ink">
                      <Sparkles size={15} className="flex-none text-brand" /> <span className="flex-1">{s}</span> <CornerDownLeft size={14} className="text-ink-muted" />
                    </button>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </form>

        <AnimatePresence initial={false}>
          {showFilters && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease }} className="overflow-hidden">
              <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-line bg-surface px-5 py-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="label">Source</span>
                  <Segmented label="Source filter" size="sm" value={source} onChange={setSource} options={[{ value: 'all', label: 'All' }, { value: 'sharepoint', label: 'SharePoint' }, { value: 'gdrive', label: 'Google Drive' }]} />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="label">Indexed</span>
                  <Segmented label="Date filter" size="sm" value={date} onChange={setDate} options={[{ value: 'any', label: 'Any time' }, { value: '1y', label: 'Past year' }, { value: '5y', label: 'Past 5 years' }]} />
                </div>
                {filtersOn && (
                  <button onClick={() => { setSource('all'); setDate('any') }} className="ml-auto text-[13px] font-medium text-brand-600 hover:underline">Clear filters</button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Section>

      <AnimatePresence mode="wait">
        {phase === 'idle' ? (
          <motion.div key="idle" variants={listVariants} initial="initial" animate="enter" exit={{ opacity: 0, y: -8, transition: { duration: 0.2 } }} className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="p-6 lg:col-span-2" hover={false}>
              <h2 className="text-[17px] font-semibold">Suggested questions</h2>
              <p className="mt-1 text-[13px] text-ink-muted">Start with one of these, or ask your own.</p>
              <motion.div variants={listVariants} className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {ANSWERS.map((a) => (
                  <motion.button key={a.q} variants={fadeUp} whileHover={{ y: -2 }} whileTap={{ scale: 0.99 }} onClick={() => run(a.q)} className="group flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 text-left transition-colors hover:border-brand-200 hover:bg-brand-50/40">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand"><Sparkles size={15} /></span>
                    <span className="text-[15px] font-medium leading-snug text-ink">{a.q}</span>
                    <span className="mt-auto flex items-center gap-1 text-[13px] font-medium text-brand-600 opacity-80 group-hover:opacity-100">Ask this <ArrowUpRight size={14} /></span>
                  </motion.button>
                ))}
              </motion.div>
            </Card>
            <Card className="p-6" hover={false}>
              <h2 className="flex items-center gap-2 text-[17px] font-semibold"><History size={17} className="text-ink-muted" /> Recent searches</h2>
              <ul className="mt-4 flex flex-col">
                {recent.map((r) => (
                  <li key={r}>
                    <button onClick={() => run(r)} className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left text-sm text-ink-2 transition-colors hover:bg-canvas hover:text-ink">
                      <Clock size={15} className="flex-none text-ink-muted" /> <span className="flex-1">{r}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex items-start gap-3 rounded-2xl bg-brand-50/60 p-4">
                <ShieldCheck size={18} className="mt-0.5 flex-none text-brand" />
                <p className="text-[13px] leading-relaxed text-ink-2">Answers only cite documents you already have permission to open in SharePoint or Google Drive.</p>
              </div>
            </Card>
          </motion.div>
        ) : (
          <motion.div key="answer" variants={{ initial: { opacity: 0, y: 12 }, enter: { opacity: 1, y: 0, transition: { duration: 0.4, ease, staggerChildren: 0.06 } } }} initial="initial" animate="enter" exit={{ opacity: 0 }} className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
            <Card className="p-5 sm:p-7" hover={false}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="max-w-[85%] rounded-2xl rounded-br-md bg-brand px-4 py-3 text-[15px] leading-relaxed text-white">{answer?.q}</div>
                <button onClick={reset} className="btn-ghost !min-h-[36px] !px-3 text-[13px]"><RotateCcw size={14} /> New search</button>
              </div>

              <div className="mt-6 flex gap-3">
                <motion.span animate={phase === 'thinking' ? { rotate: [0, 12, -12, 0] } : { rotate: 0 }} transition={{ duration: 1.4, repeat: phase === 'thinking' ? Infinity : 0 }} className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-brand-50 text-brand">
                  <Sparkles size={17} />
                </motion.span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold">ArchiVault <span className="font-normal text-ink-muted">· searched {answer?.scanned}</span></p>

                  <AnimatePresence mode="wait">
                    {phase === 'thinking' ? (
                      <motion.div key="think" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} className="mt-4 flex flex-col gap-3" aria-live="polite">
                        {STEPS.map((s, i) => (
                          <motion.div key={s} initial={{ opacity: 0, x: -6 }} animate={{ opacity: i <= step ? 1 : 0.35, x: 0 }} transition={{ delay: i * 0.05 }} className="flex items-center gap-3 text-sm">
                            {i < step ? (
                              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand text-[10px] text-white">✓</span>
                            ) : i === step ? (
                              <span className="flex h-5 w-5 items-center justify-center gap-[3px]">
                                {[0, 1, 2].map((d) => (
                                  <motion.span key={d} className="h-1.5 w-1.5 rounded-full bg-brand" animate={{ opacity: [0.3, 1, 0.3], y: [0, -2, 0] }} transition={{ duration: 0.9, repeat: Infinity, delay: d * 0.15 }} />
                                ))}
                              </span>
                            ) : (
                              <span className="h-5 w-5 rounded-full border-2 border-line" />
                            )}
                            <span className={i <= step ? 'text-ink' : 'text-ink-muted'}>{s}</span>
                          </motion.div>
                        ))}
                        <div className="mt-2 space-y-2">
                          {[92, 78, 64].map((w) => (
                            <div key={w} className="relative h-3 overflow-hidden rounded-full bg-line-soft" style={{ width: w + '%' }}>
                              <motion.div className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-surface-2 to-transparent" animate={{ x: ['-100%', '300%'] }} transition={{ duration: 1.4, repeat: Infinity, ease: 'linear' }} />
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    ) : (
                      <motion.div key="text" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 flex flex-col gap-4 text-[15px] leading-[1.7] text-ink-2" aria-live="polite">
                        <p>{reveal[0]?.text}</p>
                        {answer && answer.points.length > 0 && (
                          <ol className="flex flex-col gap-3 pl-5 marker:font-semibold marker:text-brand">
                            {answer.points.map((p, i) => {
                              const r = reveal[i + 1]
                              if (!r?.text) return null
                              return (
                                <li key={i} className="list-decimal pl-1">
                                  {r.text}
                                  {r.full &&
                                    p.cites.map((n) => {
                                      const c = citations[n - 1]
                                      const on = preview === n
                                      const allowed = visible.some((v) => v.n === n)
                                      return (
                                        <motion.button
                                          key={n}
                                          initial={{ scale: 0.6, opacity: 0 }}
                                          animate={{ scale: 1, opacity: allowed ? 1 : 0.4 }}
                                          onClick={() => allowed && setPreview(on ? null : n)}
                                          disabled={!allowed}
                                          aria-label={`Source ${n}: ${c?.doc.name}`}
                                          className={cx('ml-1 inline-flex h-5 min-w-5 -translate-y-0.5 items-center justify-center rounded-md border px-1.5 text-[11px] font-semibold transition-colors', on ? 'border-brand bg-brand text-white' : 'border-brand-200 bg-brand-50 text-brand-600 hover:bg-brand-100')}
                                        >
                                          {n}
                                        </motion.button>
                                      )
                                    })}
                                </li>
                              )
                            })}
                          </ol>
                        )}
                        {reveal[reveal.length - 1]?.text && <p>{reveal[reveal.length - 1].text}</p>}
                        {phase === 'streaming' && <motion.span className="inline-block h-4 w-[2px] bg-brand" animate={{ opacity: [1, 0] }} transition={{ duration: 0.6, repeat: Infinity }} />}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              <AnimatePresence>
                {phase === 'done' && citations.length > 0 && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease }} className="mt-7 border-t border-line-soft pt-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck size={16} className="text-ok" /> Grounded in {visible.length} source document{visible.length === 1 ? '' : 's'}</p>
                      {hidden > 0 && <Pill tone="neutral">{hidden} hidden by filters</Pill>}
                    </div>
                    <motion.div variants={listVariants} initial="initial" animate="enter" className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                      {visible.map((c) => (
                        <motion.button
                          key={c.n}
                          variants={fadeUp}
                          whileHover={{ y: -2 }}
                          onClick={() => setPreview(preview === c.n ? null : c.n)}
                          className={cx('flex gap-3 rounded-2xl border bg-surface p-4 text-left transition-[border-color,box-shadow]', preview === c.n ? 'border-brand shadow-[0_0_0_3px_rgba(47,91,234,.12)]' : 'border-line hover:border-brand-200')}
                        >
                          <span className="flex h-6 w-6 flex-none items-center justify-center rounded-md bg-brand-50 text-xs font-bold text-brand-600">{c.n}</span>
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold leading-snug text-ink">{c.doc.name}</span>
                            <span className="mt-1 block text-xs text-ink-muted">{SOURCE_LABEL[c.doc.source]} · {c.location}</span>
                            <span className="mt-2 flex items-center gap-2 text-xs font-semibold text-ok">
                              <span className="h-1 w-16 overflow-hidden rounded-full bg-line-soft"><motion.span className="block h-full bg-ok" initial={{ width: 0 }} animate={{ width: c.relevance + '%' }} transition={{ duration: 0.8, ease }} /></span>
                              {c.relevance}% match
                            </span>
                          </span>
                        </motion.button>
                      ))}
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>
            </Card>

            <motion.div layout className="xl:sticky xl:top-24">
              <AnimatePresence mode="wait">
                {active ? (
                  <motion.aside key={active.n} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0, transition: { duration: 0.35, ease } }} exit={{ opacity: 0, x: 8, transition: { duration: 0.15 } }} className="card overflow-hidden" aria-label="Document preview">
                    <div className="flex items-center justify-between border-b border-line-soft px-5 py-3.5">
                      <span className="eyebrow">Source {active.n} preview</span>
                      <button className="icon-btn -mr-2 !h-8 !w-8" onClick={() => setPreview(null)} aria-label="Close preview"><X size={16} /></button>
                    </div>
                    <div className="flex flex-col gap-5 p-5">
                      <div className="flex gap-3">
                        <FileBadge type={active.doc.type} size="lg" />
                        <div>
                          <h3 className="text-[15px] font-semibold leading-snug">{active.doc.name}</h3>
                          <p className="mt-1 flex items-center gap-1.5 text-[13px] text-ink-muted"><SourceIcon id={active.doc.source} size={18} /> {SOURCE_LABEL[active.doc.source]}</p>
                        </div>
                      </div>
                      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px]">
                        <dt className="text-ink-muted">Location</dt><dd>{active.location}</dd>
                        <dt className="text-ink-muted">Author</dt><dd>{active.doc.author}</dd>
                        <dt className="text-ink-muted">Indexed</dt><dd>{formatDate(active.doc.indexed)}</dd>
                        <dt className="text-ink-muted">Folder</dt><dd>{active.doc.folder}</dd>
                      </dl>
                      <div className="rounded-2xl border border-line bg-canvas p-4 text-sm leading-relaxed text-ink-2">
                        <p className="eyebrow mb-2">Cited passage</p>
                        …
                        <motion.mark initial={{ backgroundSize: '0% 100%' }} animate={{ backgroundSize: '100% 100%' }} transition={{ duration: 0.8, delay: 0.2, ease }} className="rounded bg-gradient-to-r from-brand-100 to-brand-100 bg-no-repeat px-0.5 text-ink" style={{ backgroundColor: 'transparent' }}>
                          {active.passage}
                        </motion.mark>
                        …
                      </div>
                      <Link href="/documents" className="btn-primary w-full">Open in Documents <ArrowUpRight size={16} /></Link>
                    </div>
                  </motion.aside>
                ) : (
                  <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="card hidden flex-col items-center gap-3 px-6 py-12 text-center xl:flex">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand"><FileSearch size={22} /></span>
                    <p className="text-sm font-semibold">Document preview</p>
                    <p className="text-[13px] leading-relaxed text-ink-muted">Select a citation to see the exact passage the answer relies on.</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
