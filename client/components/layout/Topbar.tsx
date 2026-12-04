'use client'

import { AnimatePresence, motion } from 'framer-motion'
import Link from 'next/link'
import { AlertTriangle, Bell, CheckCircle2, ChevronDown, ChevronRight, CircleHelp, Info, LogOut, Menu, Moon, Search, Settings, Sun, User } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { NOTIFICATIONS, USER } from '../../lib/data'
import { popover } from '../../lib/motion'
import { useTheme } from '../../lib/theme'
import { ROUTES } from '../../lib/router'
import type { RouteId } from '../../lib/router'
import { cx } from '../ui'

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const on = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && close()
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close()
    document.addEventListener('mousedown', on)
    document.addEventListener('keydown', k)
    return () => {
      document.removeEventListener('mousedown', on)
      document.removeEventListener('keydown', k)
    }
  }, [open, close])
  return ref
}

export function Topbar({ route, onMenu, onSearch, onHelp, onSignOut }: { route: RouteId; onMenu: () => void; onSearch: (q: string) => void; onHelp: () => void; onSignOut: () => void }) {
  const [q, setQ] = useState('')
  const [notifOpen, setNotifOpen] = useState(false)
  const [userOpen, setUserOpen] = useState(false)
  const [notes, setNotes] = useState(NOTIFICATIONS.map((n) => ({ ...n })))
  const notifRef = useOutside(notifOpen, () => setNotifOpen(false))
  const userRef = useOutside(userOpen, () => setUserOpen(false))
  const { theme, toggle } = useTheme()
  const unread = notes.filter((n) => n.unread).length
  const label = ROUTES.find((r) => r.id === route)?.label

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!q.trim()) return
    onSearch(q.trim())
    setQ('')
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-surface/80 backdrop-blur-md">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button className="icon-btn -ml-2 lg:hidden" onClick={onMenu} aria-label="Open menu">
          <Menu size={20} />
        </button>

        <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-sm md:flex">
          <Link href="/overview" className="text-ink-muted transition-colors hover:text-ink">ArchiVault</Link>
          <ChevronRight size={14} className="text-ink-muted/60" aria-hidden />
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={label} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }} className="truncate font-medium text-ink" aria-current="page">
              {label}
            </motion.span>
          </AnimatePresence>
        </nav>

        <form onSubmit={submit} className="ml-auto flex min-w-0 flex-1 items-center md:max-w-sm" role="search">
          <label htmlFor="global-search" className="sr-only">Search your knowledge base</label>
          <div className="relative w-full">
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden />
            <input id="global-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask or search anything…" className="input !min-h-[40px] bg-canvas pl-10 focus:bg-surface" />
          </div>
        </form>

        <button className="icon-btn relative overflow-hidden" onClick={toggle} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={theme === 'dark' ? 'Light mode' : 'Dark mode'}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={theme} initial={{ rotate: -90, opacity: 0, scale: 0.6 }} animate={{ rotate: 0, opacity: 1, scale: 1 }} exit={{ rotate: 90, opacity: 0, scale: 0.6 }} transition={{ duration: 0.25 }} className="flex">
              {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
            </motion.span>
          </AnimatePresence>
        </button>

        <button className="icon-btn hidden sm:inline-flex" onClick={onHelp} aria-label="Help">
          <CircleHelp size={19} />
        </button>

        <div ref={notifRef} className="relative">
          <button className="icon-btn relative" onClick={() => setNotifOpen((v) => !v)} aria-label={`Notifications, ${unread} unread`} aria-expanded={notifOpen}>
            <Bell size={19} />
            <AnimatePresence>
              {unread > 0 && (
                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="absolute right-2 top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">
                  {unread}
                </motion.span>
              )}
            </AnimatePresence>
          </button>
          <AnimatePresence>
            {notifOpen && (
              <motion.div variants={popover} initial="initial" animate="enter" exit="exit" className="fixed inset-x-3 top-[68px] origin-top-right rounded-2xl border border-line bg-surface p-2 shadow-lift sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[360px]">
                <div className="flex items-center justify-between px-3 py-2">
                  <p className="text-sm font-semibold">Notifications</p>
                  <button className="text-[13px] font-medium text-brand-600 hover:underline disabled:text-ink-muted disabled:no-underline" disabled={!unread} onClick={() => setNotes((n) => n.map((x) => ({ ...x, unread: false })))}>
                    Mark all as read
                  </button>
                </div>
                <ul>
                  {notes.map((n) => {
                    const Icon = n.kind === 'ok' ? CheckCircle2 : n.kind === 'warn' ? AlertTriangle : Info
                    return (
                      <li key={n.id}>
                        <button onClick={() => setNotes((all) => all.map((x) => (x.id === n.id ? { ...x, unread: false } : x)))} className="flex w-full gap-3 rounded-xl px-3 py-3 text-left transition-colors hover:bg-canvas">
                          <span className={cx('mt-0.5 flex h-8 w-8 flex-none items-center justify-center rounded-full', n.kind === 'ok' ? 'bg-ok-50 text-ok' : n.kind === 'warn' ? 'bg-warn-50 text-warn' : 'bg-brand-50 text-brand')}>
                            <Icon size={16} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2 text-sm font-medium">
                              {n.title}
                              {n.unread && <span className="h-1.5 w-1.5 rounded-full bg-brand" aria-label="unread" />}
                            </span>
                            <span className="mt-0.5 block text-[13px] text-ink-muted">{n.body}</span>
                          </span>
                          <span className="text-xs text-ink-muted">{n.when}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
                <p className="px-3 pb-2 pt-1 text-[11px] text-ink-muted">Sample notifications for this demo.</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div ref={userRef} className="relative">
          <button onClick={() => setUserOpen((v) => !v)} className="flex items-center gap-2 rounded-full p-1 pr-2 transition-colors hover:bg-brand-50" aria-label="Account menu" aria-expanded={userOpen}>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-xs font-semibold text-surface">{USER.initials}</span>
            <motion.span animate={{ rotate: userOpen ? 180 : 0 }} className="hidden text-ink-muted sm:block">
              <ChevronDown size={16} />
            </motion.span>
          </button>
          <AnimatePresence>
            {userOpen && (
              <motion.div variants={popover} initial="initial" animate="enter" exit="exit" className="absolute right-0 top-12 w-64 origin-top-right rounded-2xl border border-line bg-surface p-2 shadow-lift">
                <div className="px-3 py-2.5">
                  <p className="text-sm font-semibold">{USER.name}</p>
                  <p className="truncate text-[13px] text-ink-muted">{USER.email}</p>
                </div>
                <div className="my-1 h-px bg-line-soft" />
                {[
                  { icon: User, label: 'Profile settings', href: '/settings' },
                  { icon: Settings, label: 'Account settings', href: '/settings' },
                ].map((i) => (
                  <Link key={i.label} href={i.href} onClick={() => setUserOpen(false)} className="flex min-h-[40px] items-center gap-3 rounded-xl px-3 text-sm text-ink-2 hover:bg-canvas hover:text-ink">
                    <i.icon size={16} /> {i.label}
                  </Link>
                ))}
                <button onClick={() => { setUserOpen(false); onHelp() }} className="flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3 text-sm text-ink-2 hover:bg-canvas hover:text-ink">
                  <CircleHelp size={16} /> Help & Support
                </button>
                <div className="my-1 h-px bg-line-soft" />
                <button onClick={() => { setUserOpen(false); onSignOut() }} className="flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3 text-sm text-ink-2 hover:bg-canvas hover:text-ink">
                  <LogOut size={16} /> Sign out
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  )
}
