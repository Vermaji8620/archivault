'use client'

import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

export type ThemePref = 'light' | 'dark' | 'system'
export type Theme = 'light' | 'dark'

const KEY = 'av-theme'

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'dark' || v === 'light' || v === 'system' ? v : 'light'
  } catch {
    return 'light'
  }
}

interface Ctx {
  pref: ThemePref
  theme: Theme
  setPref: (p: ThemePref) => void
  toggle: () => void
}

const ThemeCtx = createContext<Ctx>({ pref: 'light', theme: 'light', setPref: () => {}, toggle: () => {} })
export const useTheme = () => useContext(ThemeCtx)

/** Applies the `dark` class to <html> and remembers the choice in this browser. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  // Keep server and first client render identical. Browser preferences are
  // restored after hydration so stored themes cannot change the initial HTML.
  const [pref, setPref] = useState<ThemePref>('light')
  const [sysDark, setSysDark] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    setPref(readPref())
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (mq) setSysDark(mq.matches)
    setReady(true)
    if (!mq) return
    const on = () => setSysDark(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  const theme: Theme = pref === 'system' ? (sysDark ? 'dark' : 'light') : pref

  useEffect(() => {
    if (!ready) return
    const root = document.documentElement
    root.classList.toggle('dark', theme === 'dark')
    root.style.colorScheme = theme
    try {
      localStorage.setItem(KEY, pref)
    } catch {
      /* storage unavailable */
    }
  }, [theme, pref, ready])

  const value = useMemo<Ctx>(() => ({ pref, theme, setPref, toggle: () => setPref(theme === 'dark' ? 'light' : 'dark') }), [pref, theme])
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>
}

/** Colors for charts, which draw in SVG and can't read Tailwind classes. */
export function useChartColors() {
  const { theme } = useTheme()
  return theme === 'dark'
    ? { brand: '#5B85FF', soft: '#3A5BB5', softer: '#2A3F78', warn: '#F0954F', grid: '#1F2A3D', axis: '#8B97AB', cursor: '#1A2438', refLine: '#5D6A80', surface: '#111A2B', dotStroke: '#111A2B' }
    : { brand: '#2F5BEA', soft: '#7FA6F7', softer: '#BFD2FB', warn: '#E07A2E', grid: '#EEF1F6', axis: '#5B6577', cursor: '#F3F6FC', refLine: '#9AA6B8', surface: '#FFFFFF', dotStroke: '#FFFFFF' }
}

export type ChartTone = 'brand' | 'soft' | 'softer' | 'warn'
