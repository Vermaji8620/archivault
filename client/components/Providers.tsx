'use client'

import { MotionConfig } from 'framer-motion'
import type { ReactNode } from 'react'
import { ThemeProvider } from '@/lib/theme'
import { ToastProvider } from '@/components/ui'

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <ToastProvider>{children}</ToastProvider>
      </MotionConfig>
    </ThemeProvider>
  )
}
