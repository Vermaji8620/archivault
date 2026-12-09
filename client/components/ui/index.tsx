'use client'

import { AnimatePresence, animate, motion, useInView, useReducedMotion } from 'framer-motion'
import { CheckCircle2, Cloud, Building2, Server, Database, Loader2, X } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { ease, itemVariants, spring } from '../../lib/motion'
import type { DocStatus, DocType, SourceId } from '../../lib/data'

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

/* ---------- Brand ---------- */

/** The ArchiVault mark: an "A" whose crossbar is a stack of records, with a spark for the AI. */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={cx('flex-none', className)} role="img" aria-label="ArchiVault">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3D6BF5" />
          <stop offset="1" stopColor="#2449C8" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="13" fill={`url(#${id})`} />
      <path d="M12.5 37 24 11.5 35.5 37" fill="none" stroke="#fff" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="20.6" y="24.4" width="6.8" height="3.4" rx="1.7" fill="#fff" />
      <rect x="18.1" y="30.2" width="11.8" height="3.4" rx="1.7" fill="#fff" fillOpacity=".7" />
      <path d="M37.5 6l1.25 3.25L42 10.5l-3.25 1.25L37.5 15l-1.25-3.25L33 10.5l3.25-1.25z" fill="#DCE7FF" />
    </svg>
  )
}

/** Mark plus wordmark. */
export function Logo({ size = 32, showName = true, className }: { size?: number; showName?: boolean; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-2.5', className)}>
      <LogoMark size={size} />
      {showName && (
        <span className="font-bold tracking-[-0.03em] text-ink" style={{ fontSize: Math.round(size * 0.6) }}>
          ArchiVault
        </span>
      )}
    </span>
  )
}

/* ---------- Surfaces ---------- */

export function Card({ children, className, hover = true, as = 'div' }: { children: ReactNode; className?: string; hover?: boolean; as?: 'div' | 'section' | 'article' }) {
  const reduce = useReducedMotion()
  const C = motion[as]
  return (
    <C
      variants={itemVariants}
      whileHover={hover && !reduce ? { y: -2 } : undefined}
      transition={spring}
      className={cx('card min-w-0', hover && 'card-hover', className)}
    >
      {children}
    </C>
  )
}

export function Section({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.section variants={itemVariants} className={className}>
      {children}
    </motion.section>
  )
}

export function Skeleton({ className, style }: { className: string; style?: CSSProperties }) {
  return <span aria-hidden="true" className={cx('block animate-pulse rounded-md bg-line-soft', className)} style={style} />
}

export function CardHeader({ title, subtitle, right }: { title: string; subtitle?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-[17px] font-semibold text-ink">{title}</h2>
        {subtitle && <p className="mt-1 text-[13px] text-ink-muted">{subtitle}</p>}
      </div>
      {right}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <motion.header variants={itemVariants} className="flex flex-wrap items-end justify-between gap-5 pb-2 pt-2 sm:pt-4">
      <div className="max-w-2xl">
        {eyebrow}
        <h1 className="text-[30px] font-semibold leading-[1.1] tracking-tightest text-ink sm:text-[40px]">{title}</h1>
        {subtitle && <p className="mt-3 text-[15px] leading-relaxed text-ink-3 sm:text-[17px]">{subtitle}</p>}
      </div>
      {actions && <div className="flex w-full flex-wrap gap-3 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">{actions}</div>}
    </motion.header>
  )
}

/* ---------- Labels ---------- */

export function Pill({ children, tone = 'brand', dot = false, className }: { children: ReactNode; tone?: 'brand' | 'ok' | 'warn' | 'info' | 'neutral' | 'amber'; dot?: boolean; className?: string }) {
  const tones = {
    brand: 'bg-brand-50 text-brand-600',
    ok: 'bg-ok-50 text-ok',
    warn: 'bg-warn-50 text-warn',
    info: 'bg-info-50 text-info',
    neutral: 'bg-line-soft text-ink-2',
    amber: 'bg-amber-50 text-amber',
  }
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold', tones[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}

/** Marks where a number comes from: the case study, or illustrative sample data. */
export function DataTag({ kind }: { kind: 'case' | 'sample' }) {
  return kind === 'case' ? (
    <Pill tone="brand" className="!px-2 !py-0.5 !text-[11px]">Case study</Pill>
  ) : (
    <Pill tone="amber" className="!px-2 !py-0.5 !text-[11px]">Sample</Pill>
  )
}

export function StatusBadge({ status }: { status: DocStatus }) {
  const map = { Indexed: 'brand', Processing: 'info', Queued: 'neutral', Failed: 'warn' } as const
  return <Pill tone={map[status]} dot>{status}</Pill>
}

export function FileBadge({ type, size = 'md' }: { type: DocType | string; size?: 'md' | 'lg' }) {
  return (
    <span
      className={cx(
        'flex flex-none items-end justify-center rounded-lg bg-brand-50 font-bold text-brand-600',
        size === 'md' ? 'h-10 w-8 pb-1 text-[9px]' : 'h-14 w-11 pb-1.5 text-[11px]',
      )}
    >
      {type}
    </span>
  )
}

export const SOURCE_META: Record<SourceId, { icon: typeof Cloud; tint: string; fg: string }> = {
  sharepoint: { icon: Building2, tint: 'bg-brand-50', fg: 'text-brand-600' },
  gdrive: { icon: Cloud, tint: 'bg-ok-50', fg: 'text-ok' },
  fileserver: { icon: Server, tint: 'bg-line-soft', fg: 'text-ink-2' },
  upload: { icon: Cloud, tint: 'bg-brand-50', fg: 'text-brand-600' },
}

export function SourceIcon({ id, size = 40 }: { id: string; size?: number }) {
  const m = SOURCE_META[id as SourceId] ?? { icon: Database, tint: 'bg-line-soft', fg: 'text-ink-2' }
  const I = m.icon
  return (
    <span className={cx('flex flex-none items-center justify-center rounded-xl', m.tint, m.fg)} style={{ width: size, height: size }}>
      <I size={size * 0.48} strokeWidth={1.9} aria-hidden />
    </span>
  )
}

/* ---------- Controls ---------- */

export function Segmented<T extends string>({ options, value, onChange, label, size = 'md' }: { options: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; label: string; size?: 'sm' | 'md' }) {
  const id = useId()
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full bg-line-soft p-1">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cx('relative whitespace-nowrap rounded-full font-medium transition-colors', size === 'sm' ? 'px-3 py-1.5 text-[13px]' : 'px-4 py-2 text-sm', on ? 'text-ink' : 'text-ink-muted hover:text-ink')}
          >
            {on && <motion.span layoutId={'seg-' + id} transition={spring} className="absolute inset-0 rounded-full bg-surface-2 shadow-thumb" />}
            <span className="relative flex items-center gap-1.5">{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}

export function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  const id = useId()
  return (
    <div className="flex items-start justify-between gap-6 py-4">
      <label htmlFor={id} className="cursor-pointer">
        <span className="block text-sm font-medium text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-[13px] leading-relaxed text-ink-muted">{description}</span>}
      </label>
      <button
        id={id}
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx('relative mt-0.5 h-7 w-12 flex-none rounded-full transition-colors duration-300', checked ? 'bg-brand' : 'bg-line-strong')}
      >
        <motion.span layout transition={spring} className={cx('absolute top-1 h-5 w-5 rounded-full bg-white shadow', checked ? 'right-1' : 'left-1')} />
      </button>
    </div>
  )
}

/** A button that shows a spinner while its async action runs, then a brief confirmation. */
export function AsyncButton({ onRun, children, done = 'Done', variant = 'primary', className, icon }: { onRun: () => Promise<void>; children: ReactNode; done?: string; variant?: 'primary' | 'secondary'; className?: string; icon?: ReactNode }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const run = async () => {
    if (state !== 'idle') return
    setState('busy')
    await onRun()
    setState('done')
    setTimeout(() => setState('idle'), 1600)
  }
  return (
    <motion.button whileTap={{ scale: 0.97 }} onClick={run} disabled={state === 'busy'} className={cx(variant === 'primary' ? 'btn-primary' : 'btn-secondary', className)}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={state} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15 }} className="flex items-center gap-2">
          {state === 'busy' ? <Loader2 size={16} className="animate-spin" /> : state === 'done' ? <CheckCircle2 size={16} /> : icon}
          {state === 'done' ? done : children}
        </motion.span>
      </AnimatePresence>
    </motion.button>
  )
}

/* ---------- Numbers ---------- */

/** Counts up to a number the first time it scrolls into view. Keeps any prefix/suffix (e.g. "500K+", "84%"). */
export function CountUp({ value, className }: { value: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true })
  const reduce = useReducedMotion()
  const m = value.match(/^([^\d]*)([\d,.]+)(.*)$/)
  const target = m ? parseFloat(m[2].replace(/,/g, '')) : 0
  const [shown, setShown] = useState(reduce || !m ? value : m[1] + '0' + m[3])
  useEffect(() => {
    if (!m || reduce) {
      setShown(value)
      return
    }
    if (!inView) {
      setShown(m[1] + '0' + m[3])
      return
    }
    const decimals = (m[2].split('.')[1] || '').length
    const c = animate(target * 0.4, target, {
      duration: 1.1,
      ease,
      onUpdate: (v) => setShown(m[1] + v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + m[3]),
      onComplete: () => setShown(value),
    })
    return () => c.stop()
  }, [value, inView, reduce]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span ref={ref} className={cx('tabular-nums', className)}>
      {shown}
    </span>
  )
}

export function Progress({ value, tone = 'brand', className }: { value: number; tone?: 'brand' | 'warn' | 'ok'; className?: string }) {
  const color = { brand: 'bg-brand', warn: 'bg-warn-bar', ok: 'bg-ok' }[tone]
  return (
    <div className={cx('h-1.5 overflow-hidden rounded-full bg-line-soft', className)} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <motion.div className={cx('h-full rounded-full', color)} initial={{ width: 0 }} animate={{ width: value + '%' }} transition={{ duration: 0.9, ease }} />
    </div>
  )
}

/* ---------- Overlays ---------- */

export function Modal({ open, onClose, title, children, width = 'max-w-lg' }: { open: boolean; onClose: () => void; title: string; children: ReactNode; width?: string }) {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.3, ease } }}
            exit={{ opacity: 0, y: 16, scale: 0.98, transition: { duration: 0.15 } }}
            className={cx('relative max-h-[92vh] w-full overflow-y-auto rounded-t-card bg-surface p-6 shadow-lift sm:rounded-card', width)}
          >
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 className="text-lg font-semibold">{title}</h2>
              <button className="icon-btn -mr-2" onClick={onClose} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* ---------- Toasts ---------- */

type Toast = { id: number; text: string }
const ToastCtx = createContext<(text: string) => void>(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const push = useCallback((text: string) => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, text }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.25, ease }}
              className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-ink px-5 py-3 text-sm font-medium text-surface shadow-lift"
            >
              <CheckCircle2 size={16} className="text-brand-200" />
              {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  )
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center gap-3 px-4 py-14 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand">{icon}</div>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="max-w-sm text-sm leading-relaxed text-ink-muted">{body}</p>
      {action}
    </motion.div>
  )
}
