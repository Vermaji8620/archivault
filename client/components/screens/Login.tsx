'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { AlertCircle, ArrowLeft, ArrowRight, Building2, CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail, Moon, ShieldCheck, Sparkles, Sun } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { DataTag, Logo, cx } from '../ui'
import { CASE_STUDY, USER } from '../../lib/data'
import { ease } from '../../lib/motion'
import { useTheme } from '../../lib/theme'

type View = 'signin' | 'reset' | 'reset-sent'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** The product preview on the brand panel: a question, a grounded answer and its sources. */
function PreviewCard() {
  const rows = [
    { w: '92%', d: 0.9 },
    { w: '84%', d: 1.0 },
    { w: '68%', d: 1.1 },
  ]
  return (
    <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.3, ease }} className="relative w-full max-w-[460px]">
      <div className="card p-5 shadow-lift">
        <motion.div initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.55, duration: 0.45, ease }} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-brand px-4 py-2.5 text-[13px] leading-relaxed text-white">
          What did we recommend for similar client challenges?
        </motion.div>
        <div className="mt-4 flex gap-3">
          <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-brand-50 text-brand"><Sparkles size={15} /></span>
          <div className="flex-1 space-y-2.5 pt-1">
            {rows.map((r) => (
              <motion.div key={r.w} className="h-2.5 rounded-full bg-line-soft" initial={{ width: 0 }} animate={{ width: r.w }} transition={{ delay: r.d, duration: 0.6, ease }} />
            ))}
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          {[
            ['Enterprise Strategy Review', 'SharePoint · p. 3', '96%'],
            ['Supply Chain Resilience', 'SharePoint · slide 14', '87%'],
          ].map(([t, m, r], i) => (
            <motion.div key={t} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.35 + i * 0.12, duration: 0.4, ease }} className="rounded-xl border border-line p-3">
              <p className="text-[12px] font-semibold leading-snug text-ink">{t}</p>
              <p className="mt-0.5 text-[11px] text-ink-muted">{m}</p>
              <p className="mt-1.5 text-[11px] font-semibold text-ok">{r} match</p>
            </motion.div>
          ))}
        </div>
      </div>
      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 1.7, duration: 0.4, ease }} className="absolute -bottom-5 -left-5 flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-2 text-[12px] font-semibold shadow-lift">
        <ShieldCheck size={15} className="text-ok" /> Every answer cites its sources
      </motion.div>
    </motion.div>
  )
}

function Field({ id, label, icon, error, children, right }: { id: string; label: string; icon: ReactNode; error?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label htmlFor={id} className="text-[13px] font-medium text-ink-2">{label}</label>
        {right}
      </div>
      <div className="relative">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted">{icon}</span>
        {children}
      </div>
      <AnimatePresence initial={false}>
        {error && (
          <motion.p id={id + '-err'} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mt-1.5 flex items-center gap-1.5 overflow-hidden text-[13px] text-warn" role="alert">
            <AlertCircle size={14} /> {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  )
}

export default function Login({ onSignIn }: { onSignIn: (remember: boolean) => void }) {
  const { theme, toggle } = useTheme()
  const [view, setView] = useState<View>('signin')
  const [email, setEmail] = useState(USER.email)
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [remember, setRemember] = useState(true)
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [busy, setBusy] = useState<null | 'password' | 'microsoft' | 'google'>(null)
  const [done, setDone] = useState(false)
  const [resetEmail, setResetEmail] = useState('')

  const finish = (method: 'password' | 'microsoft' | 'google') => {
    setBusy(method)
    setTimeout(() => {
      setDone(true)
      setTimeout(() => onSignIn(remember), 550)
    }, 1000)
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const next: typeof errors = {}
    if (!EMAIL_RE.test(email.trim())) next.email = 'Enter a valid work email.'
    if (password.length < 6) next.password = 'Password must be at least 6 characters.'
    setErrors(next)
    if (Object.keys(next).length === 0) finish('password')
  }

  const sendReset = (e: FormEvent) => {
    e.preventDefault()
    if (!EMAIL_RE.test(resetEmail.trim())) return setErrors({ email: 'Enter a valid work email.' })
    setErrors({})
    setView('reset-sent')
  }

  return (
    <div className="flex min-h-screen bg-canvas">
      {/* Brand panel */}
      <aside className="bg-atmosphere relative hidden flex-1 flex-col justify-between overflow-hidden border-r border-line p-10 lg:flex xl:p-14">
        <div aria-hidden className="pointer-events-none absolute -right-40 top-1/3 h-[520px] w-[520px] rounded-full bg-brand/10 blur-3xl" />
        <Logo size={40} />
        <div className="relative flex flex-col gap-12">
          <div className="max-w-[520px]">
            <motion.h1 initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease }} className="text-[40px] font-semibold leading-[1.08] tracking-tightest text-ink xl:text-[46px]">
              {CASE_STUDY.tagline}
            </motion.h1>
            <motion.p initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.1, ease }} className="mt-4 text-[17px] leading-relaxed text-ink-3">
              Ask questions in plain language and get answers grounded in years of engagement notes, reports and archived records.
            </motion.p>
          </div>
          <PreviewCard />
        </div>
        <div className="relative flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] text-ink-3">
          <span className="flex items-center gap-2"><strong className="text-ink">500K+</strong> document chunks indexed <DataTag kind="case" /></span>
          <span className="flex items-center gap-2"><strong className="text-ink">{CASE_STUDY.accuracy}%</strong> query accuracy <DataTag kind="case" /></span>
        </div>
      </aside>

      {/* Form panel */}
      <main className="relative flex w-full flex-col items-center justify-center px-5 py-10 sm:px-10 lg:w-[520px] lg:flex-none xl:w-[580px]">
        <button onClick={toggle} className="icon-btn absolute right-4 top-4" aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
          {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
        </button>

        <div className="w-full max-w-[400px]">
          <div className="mb-10 lg:hidden"><Logo size={38} /></div>

          <AnimatePresence mode="wait">
            {view === 'signin' && (
              <motion.div key="signin" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.4, ease } }} exit={{ opacity: 0, y: -8, transition: { duration: 0.15 } }}>
                <h2 className="text-[28px] font-semibold tracking-tightest text-ink sm:text-[32px]">Welcome back</h2>
                <p className="mt-2 text-[15px] text-ink-3">Sign in to your ArchiVault workspace.</p>

                <div className="mt-8 flex flex-col gap-3">
                  {([['microsoft', 'Microsoft', Building2], ['google', 'Google', Mail]] as const).map(([id, name, Icon]) => (
                    <motion.button key={id} type="button" whileTap={{ scale: 0.98 }} onClick={() => finish(id)} disabled={!!busy} className="btn-secondary w-full whitespace-nowrap">
                      {busy === id ? <Loader2 size={16} className="animate-spin" /> : <Icon size={16} />} Continue with {name}
                    </motion.button>
                  ))}
                </div>

                <div className="my-7 flex items-center gap-3 text-[12px] text-ink-muted">
                  <span className="h-px flex-1 bg-line" /> or sign in with email <span className="h-px flex-1 bg-line" />
                </div>

                <form onSubmit={submit} noValidate className="flex flex-col gap-4">
                  <Field id="login-email" label="Work email" icon={<Mail size={16} />} error={errors.email}>
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => { setEmail(e.target.value); if (errors.email) setErrors((x) => ({ ...x, email: undefined })) }}
                      aria-invalid={!!errors.email}
                      aria-describedby={errors.email ? 'login-email-err' : undefined}
                      className={cx('input pl-11', errors.email && '!border-warn/60')}
                      placeholder="name@firm.com"
                    />
                  </Field>
                  <Field
                    id="login-password"
                    label="Password"
                    icon={<Lock size={16} />}
                    error={errors.password}
                    right={<button type="button" onClick={() => { setResetEmail(email); setErrors({}); setView('reset') }} className="text-[13px] font-medium text-brand-600 hover:underline">Forgot password?</button>}
                  >
                    <input
                      id="login-password"
                      type={show ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => { setPassword(e.target.value); if (errors.password) setErrors((x) => ({ ...x, password: undefined })) }}
                      aria-invalid={!!errors.password}
                      aria-describedby={errors.password ? 'login-password-err' : undefined}
                      className={cx('input pl-11 pr-12', errors.password && '!border-warn/60')}
                      placeholder="At least 6 characters"
                    />
                    <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-ink-muted hover:bg-brand-50 hover:text-brand-600" aria-label={show ? 'Hide password' : 'Show password'}>
                      {show ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </Field>

                  <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink-2">
                    <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 rounded border-line-strong accent-brand" />
                    Keep me signed in
                  </label>

                  <motion.button whileTap={{ scale: 0.98 }} type="submit" disabled={!!busy} className={cx('btn-primary mt-2 w-full !min-h-[48px] text-[15px]', done && '!bg-ok')}>
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span key={done ? 'done' : busy === 'password' ? 'busy' : 'idle'} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15 }} className="flex items-center gap-2">
                        {done ? <><CheckCircle2 size={17} /> Signed in</> : busy === 'password' ? <><Loader2 size={17} className="animate-spin" /> Signing in…</> : <>Sign in <ArrowRight size={17} /></>}
                      </motion.span>
                    </AnimatePresence>
                  </motion.button>
                </form>

                <p className="mt-6 rounded-2xl bg-brand-50/70 p-3.5 text-[12.5px] leading-relaxed text-ink-2">
                  Demo sign-in: any valid email with a password of 6+ characters works. Nothing is sent to a server.
                </p>
              </motion.div>
            )}

            {view === 'reset' && (
              <motion.div key="reset" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0, transition: { duration: 0.35, ease } }} exit={{ opacity: 0, x: -12, transition: { duration: 0.15 } }}>
                <button onClick={() => { setErrors({}); setView('signin') }} className="mb-6 inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-muted hover:text-ink"><ArrowLeft size={15} /> Back to sign in</button>
                <h2 className="text-[28px] font-semibold tracking-tightest">Reset your password</h2>
                <p className="mt-2 text-[15px] text-ink-3">Enter your work email and we'll send you a reset link.</p>
                <form onSubmit={sendReset} noValidate className="mt-8 flex flex-col gap-4">
                  <Field id="reset-email" label="Work email" icon={<Mail size={16} />} error={errors.email}>
                    <input id="reset-email" type="email" value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} aria-invalid={!!errors.email} className="input pl-11" placeholder="name@firm.com" autoFocus />
                  </Field>
                  <motion.button whileTap={{ scale: 0.98 }} type="submit" className="btn-primary w-full !min-h-[48px]">Send reset link</motion.button>
                </form>
              </motion.div>
            )}

            {view === 'reset-sent' && (
              <motion.div key="sent" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1, transition: { duration: 0.35, ease } }} exit={{ opacity: 0 }} className="text-center">
                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18, delay: 0.1 }} className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-ok-50 text-ok">
                  <CheckCircle2 size={30} />
                </motion.span>
                <h2 className="mt-6 text-[26px] font-semibold tracking-tightest">Check your inbox</h2>
                <p className="mt-2 text-[15px] leading-relaxed text-ink-3">In the live product a reset link would go to <strong className="text-ink">{resetEmail}</strong>. This demo doesn't send email.</p>
                <button onClick={() => setView('signin')} className="btn-secondary mt-8 w-full">Back to sign in</button>
              </motion.div>
            )}
          </AnimatePresence>

          <p className="mt-10 text-center text-[12px] text-ink-muted">Protected by single sign-on and multi-factor authentication in your workspace settings.</p>
        </div>
      </main>
    </div>
  )
}
