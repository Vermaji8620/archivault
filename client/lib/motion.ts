import type { Transition, Variants } from 'framer-motion'

export const ease = [0.22, 1, 0.36, 1] as const

export const spring: Transition = { type: 'spring', stiffness: 380, damping: 32, mass: 0.8 }

/** Page container: fades in, then reveals its children one after another. */
export const pageVariants: Variants = {
  initial: { opacity: 0, y: 12 },
  enter: { opacity: 1, y: 0, transition: { duration: 0.42, ease, when: 'beforeChildren', staggerChildren: 0.06 } },
  exit: { opacity: 0, y: -8, transition: { duration: 0.2, ease } },
}

/** A section inside a page. */
export const itemVariants: Variants = {
  initial: { opacity: 0, y: 16 },
  enter: { opacity: 1, y: 0, transition: { duration: 0.5, ease } },
}

export const listVariants: Variants = {
  initial: {},
  enter: { transition: { staggerChildren: 0.05 } },
}

export const fadeUp: Variants = {
  initial: { opacity: 0, y: 10 },
  enter: { opacity: 1, y: 0, transition: { duration: 0.4, ease } },
  exit: { opacity: 0, y: 6, transition: { duration: 0.15 } },
}

export const popover: Variants = {
  initial: { opacity: 0, y: -6, scale: 0.98 },
  enter: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.18, ease } },
  exit: { opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.12 } },
}
