'use client'

import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { BookOpen, Mail, MessageCircle } from 'lucide-react'
import { Modal, useToast } from '@/components/ui'
import { apiRequest } from '@/lib/api'
import { Sidebar } from '@/components/layout/Sidebar'
import { Topbar } from '@/components/layout/Topbar'
import type { RouteId } from '@/lib/router'
import { pageVariants } from '@/lib/motion'

const navIds: RouteId[] = ['overview', 'search', 'documents', 'sources', 'analytics', 'team', 'settings']

function routeFromPath(pathname: string): RouteId {
  const segment = pathname.split('/').filter(Boolean).at(-1)
  return navIds.includes(segment as RouteId) ? segment as RouteId : 'overview'
}

function readCollapsed() {
  if (typeof window === 'undefined') return false
  try { return localStorage.getItem('av-sidebar') === 'collapsed' } catch { return false }
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const pushToast = useToast()
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const route = routeFromPath(pathname ?? '')

  useEffect(() => {
    try { localStorage.setItem('av-sidebar', collapsed ? 'collapsed' : 'open') } catch { /* storage unavailable */ }
  }, [collapsed])

  useEffect(() => { window.scrollTo({ top: 0 }) }, [pathname])

  const globalSearch = (query: string) => router.push(`/search?q=${encodeURIComponent(query)}`)
  const signOut = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' })
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Could not sign out. Please try again.')
      return
    }
    router.replace('/login')
    router.refresh()
  }

  return (
    <>
      <div className="flex min-h-screen bg-canvas">
        <Sidebar route={route} collapsed={collapsed} onToggle={() => setCollapsed((value) => !value)} mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} onHelp={() => setHelpOpen(true)} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar route={route} onMenu={() => setMobileOpen(true)} onSearch={globalSearch} onHelp={() => setHelpOpen(true)} onSignOut={signOut} />
          <main className="bg-atmosphere flex-1">
            <motion.div
              key={pathname}
              variants={pageVariants}
              initial="initial"
              animate="enter"
              className="mx-auto w-full max-w-[1480px] px-4 pb-16 pt-6 sm:px-6 lg:px-10 lg:pt-8"
            >
              {children}
            </motion.div>
          </main>
        </div>
      </div>
      <Modal open={helpOpen} onClose={() => setHelpOpen(false)} title="Help & Support">
        <p className="text-sm leading-relaxed text-ink-3">This is a frontend demo of ArchiVault. Search answers, documents and integrations use sample data, and no live systems are connected.</p>
        <div className="mt-5 grid gap-3">
          {[
            { icon: BookOpen, title: 'Getting started guide', body: 'How indexing, search and citations work.' },
            { icon: MessageCircle, title: 'Ask the team', body: 'Questions about your pilot workspace.' },
            { icon: Mail, title: 'support@archivault.example', body: 'Example address for this demo.' },
          ].map((item) => (
            <div key={item.title} className="flex items-start gap-3 rounded-2xl border border-line p-4">
              <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-brand-50 text-brand"><item.icon size={17} /></span>
              <span><span className="block text-sm font-semibold">{item.title}</span><span className="mt-0.5 block text-[13px] text-ink-muted">{item.body}</span></span>
            </div>
          ))}
        </div>
      </Modal>
    </>
  )
}
