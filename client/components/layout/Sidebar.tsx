'use client'

import { AnimatePresence, motion } from 'framer-motion'
import Link from 'next/link'
import { BarChart3, Database, FileText, LayoutDashboard, LifeBuoy, PanelLeftClose, PanelLeftOpen, Settings, Sparkles, UserCog, Users, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ROUTES } from '../../lib/router'
import type { RouteId } from '../../lib/router'
import { USER } from '../../lib/data'
import { spring } from '../../lib/motion'
import { Logo, cx } from '../ui'

const ICONS: Record<RouteId, LucideIcon> = {
  overview: LayoutDashboard,
  search: Sparkles,
  documents: FileText,
  sources: Database,
  analytics: BarChart3,
  team: Users,
  settings: Settings,
}

interface Props {
  route: RouteId
  collapsed: boolean
  onToggle: () => void
  mobileOpen: boolean
  onCloseMobile: () => void
  onHelp: () => void
}

function NavItem({ id, label, active, collapsed, onClick, layoutGroup }: { id: RouteId; label: string; active: boolean; collapsed: boolean; onClick: () => void; layoutGroup: string }) {
  const Icon = ICONS[id]
  return (
    <Link
      href={'/' + id}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? label : undefined}
      className={cx('group relative flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors', active ? 'text-brand-600' : 'text-ink-2 hover:text-ink', collapsed && 'justify-center px-0')}
    >
      {active && <motion.span layoutId={layoutGroup} transition={spring} className="absolute inset-0 rounded-xl bg-brand-50" />}
      {!active && <span className="absolute inset-0 rounded-xl bg-canvas opacity-0 transition-opacity group-hover:opacity-100" />}
      <motion.span className="relative" animate={{ scale: active ? 1.08 : 1 }} transition={spring}>
        <Icon size={19} strokeWidth={active ? 2.2 : 1.9} aria-hidden />
      </motion.span>
      {!collapsed && <span className="relative truncate">{label}</span>}
    </Link>
  )
}

function SidebarBody({ route, collapsed, onToggle, onNavigate, onHelp, layoutGroup, mobile }: { route: RouteId; collapsed: boolean; onToggle?: () => void; onNavigate: () => void; onHelp: () => void; layoutGroup: string; mobile?: boolean }) {
  return (
    <div className="flex h-full flex-col gap-6 p-4">
      <div className={cx('flex items-center gap-2.5 px-1 pt-1', collapsed && 'justify-center px-0')}>
        <Link href="/overview" onClick={onNavigate} className="flex items-center gap-2.5" aria-label="ArchiVault home">
          <Logo size={34} showName={!collapsed} />
        </Link>
      </div>

      <nav aria-label="Main" className="flex flex-col gap-1">
        {!collapsed && <p className="eyebrow px-3 pb-1">Workspace</p>}
        {ROUTES.map((r) => (
          <NavItem key={r.id} id={r.id} label={r.label} active={route === r.id} collapsed={collapsed} onClick={onNavigate} layoutGroup={layoutGroup} />
        ))}
      </nav>

      <div className="mt-auto flex flex-col gap-1">
        <button onClick={onHelp} title={collapsed ? 'Help & Support' : undefined} className={cx('flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium text-ink-2 transition-colors hover:bg-canvas hover:text-ink', collapsed && 'justify-center px-0')}>
          <LifeBuoy size={19} strokeWidth={1.9} aria-hidden />
          {!collapsed && 'Help & Support'}
        </button>
        <Link href="/settings" onClick={onNavigate} title={collapsed ? 'Account Settings' : undefined} className={cx('flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium text-ink-2 transition-colors hover:bg-canvas hover:text-ink', collapsed && 'justify-center px-0')}>
          <UserCog size={19} strokeWidth={1.9} aria-hidden />
          {!collapsed && 'Account Settings'}
        </Link>
        <div className={cx('mt-2 flex items-center gap-3 rounded-2xl border border-line bg-canvas/60 p-2.5', collapsed && 'justify-center border-0 bg-transparent p-0')}>
          <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-ink text-[13px] font-semibold text-surface">{USER.initials}</span>
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-semibold">{USER.name}</p>
              <p className="truncate text-xs text-ink-muted">{USER.role}</p>
            </div>
          )}
        </div>
        {!mobile && onToggle && (
          <button onClick={onToggle} className={cx('mt-1 flex min-h-[40px] items-center gap-3 rounded-xl px-3 text-[13px] font-medium text-ink-muted transition-colors hover:bg-canvas hover:text-ink', collapsed && 'justify-center px-0')} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            {!collapsed && 'Collapse'}
          </button>
        )}
      </div>
    </div>
  )
}

export function Sidebar({ route, collapsed, onToggle, mobileOpen, onCloseMobile, onHelp }: Props) {
  return (
    <>
      {/* Desktop */}
      <motion.aside
        animate={{ width: collapsed ? 84 : 264 }}
        transition={spring}
        className="sticky top-0 hidden h-screen flex-none border-r border-line bg-surface lg:block"
      >
        <SidebarBody route={route} collapsed={collapsed} onToggle={onToggle} onNavigate={() => {}} onHelp={onHelp} layoutGroup="nav-desktop" />
      </motion.aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/40" onClick={onCloseMobile} />
            <motion.aside
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={spring}
              className="absolute inset-y-0 left-0 w-[280px] max-w-[85vw] bg-surface shadow-lift"
              aria-label="Navigation"
            >
              <button className="icon-btn absolute right-3 top-4" onClick={onCloseMobile} aria-label="Close menu">
                <X size={18} />
              </button>
              <SidebarBody
                route={route}
                collapsed={false}
                mobile
                onNavigate={onCloseMobile}
                onHelp={() => {
                  onCloseMobile()
                  onHelp()
                }}
                layoutGroup="nav-mobile"
              />
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

